# Character voice continuity by video model

1 December 2026. We submitted 131 search queries and opened the 119 resources listed below. The first four groups cover model authors, providers and implementations. The remaining groups cover measurement methods. A paper reporting speaker recognition on its own dataset does not establish the success rate of any video model on this cast.

## Choosing a voice input

| Saved model and operation | What to send | What to check in the output |
|---|---|---|
| LTX-2.5 distilled on GenAI with Licon MSR V2 | Assign each speaking character to their own face and audio pair in subject slots 1 and 2. Keep a clean voice sample and put the new words and delivery in the turn. Verify the gateway advertises voice inputs for this model. | Inspect the first utterance and the other speaker’s replies. Compare against each submitted sample for copied words or waveform fragments. The model generates a new performance. [Licon’s model card](https://huggingface.co/LiconStudio/LTX-2.5-Multiple-Subject-Reference) |
| Hosted LTX API Pro/Fast and installed LTX Desktop Audio-to-Video | Render the exact lines in the chosen voices first. Attach the composed dialogue track and opening picture. Choose a supported duration and preserve the source interval. The named GenAI scene operation does not accept this input. | Compare the delivered track with the signed source, including the start, gaps and tail. A difference warrants listening for a replaced voice, an added sound, a timing shift or a cut. Inspect mouth motion separately. [Audio endpoint](https://docs.ltx.io/api-documentation/api-reference/async-video-generation/submit-audio-to-video) |
| LTX image-only, keyframe or generic MLX video | Use the selected adapter’s actual input contract. When it has no voice input, keep a non-speaking picture and the planned external voiceover. For physical dialogue that requires the selected voice, use a compatible operation after changing the project or scene selection. | A first-frame image or an English voice description cannot bind an audio recording. [Pipeline selection](https://github.com/Lightricks/LTX-2/blob/main/packages/ltx-pipelines/docs/pipeline-selection.md) |
| Seedance reference, including 2.0 and 2.5 | Bind each voice to its own numbered audio input and character. State the intended timbre, direct each new turn, and exclude the sample’s words and intonation. Apply the selected version’s input limits. On first-frame generation use the explicit generated-dialogue choice when available. | Check both reference replay and who speaks each line. A transcript can be correct after a speaker swap. [BytePlus FAQ](https://ai.byteplus.com/en/help/article/how-do-i-keep-a-consistent-voice-timbre-when-using-a-reference-audio-and-avoid-the-model-reading-the-reference-content-aloud) |
| GenAI H3, local FastH3 Omni, MiniMax H3 API | Use each adapter’s numbered speaker and audio slots. Preserve the digest of the actual bytes submitted, including converted samples. Keep reference video audio away from character samples. MiniMax’s hosted API uses its own request format and limits. | Compare the native and delivered files where both exist. Listen before the first word and after the last. Inspect the fallback when a cropped excerpt is too short to identify. [MiniMax API](https://platform.minimax.io/docs/api-reference/video-generation-v2-create) · [FastH3](https://huggingface.co/FastVideo/FastVideo-FastH3-Omni-8-Step-V1) |
| HeyGen Video 1 reference | Upload visual and audio assets separately. Use the same asset order and the corresponding picture and audio numbers in the prompt. With prompt enhancement disabled the compiled text is preserved. The model contract documents up to three audio references. | Review the generated speaker against the sample and previous selected take. The provider documents reference inputs and describes the output as generated dialogue. The avatar API has a different contract. [HeyGen model guide](https://developers.heygen.com/docs/models/heygen-video.md) |
| Google Cloud Veo 3.1 and authorized Seedance first-frame dialogue | Keep the cast’s described timbre, accent and turn order with each quoted line. Retain a pinned audition locally for comparison when available. No voice file is sent on these operations. | Compare the current performance with the audition and previous selected scene. Exact identity remains a listening decision. Keep the default refusal when the production requires a pinned voice. [Google prompting guide](https://cloud.google.com/blog/products/ai-machine-learning/ultimate-prompting-guide-for-veo-3-1) |

## Choosing a measurement

Reference copying and supplied-audio fidelity require opposite interpretations. An exact recording in a timbre-reference render can explain hearing an audition line. Similar audio in a render driven by a finished recording is expected. The plugin checks signed inputs and output hashes and keeps both results separate from speaker approval.

The supplied-track checker compares a mono speech-frequency band, compensates for a small codec offset, and checks 250 ms windows. It reports the recording length difference and number of changed windows. Sufficiently loud ambience, an edit or a different channel mix can trigger a difference. A model-generated performance is compared by listening. Short utterances, changes of language, background audio and speaker overlap make an uncalibrated speaker-embedding cutoff unreliable. [Utterance length](https://www.isca-archive.org/eurospeech_1993/hannah93_eurospeech.html) · [Automatic speaker similarity](https://www.isca-archive.org/interspeech_2022/deja22_interspeech.html) · [Short-duration evaluation](https://www.isca-archive.org/interspeech_2020/zeinali20_interspeech.html)

Transcript insertions, deletions and substitutions help locate line errors. Turn assignment and visible mouth timing need separate evidence. Compare per authored turn when the recording permits. [Multi-talker WER](https://arxiv.org/abs/2508.02112) · [Diarization](https://arxiv.org/abs/1911.01255) · [Word timing](https://arxiv.org/abs/2303.00747)

## Sources opened

### LTX, MSR and supplied recordings

1. [Generate video from audio | LTX Documentation](https://docs.ltx.io/api-documentation/api-reference/async-video-generation/submit-audio-to-video)
2. [LTX-2.5 | LTX Documentation](https://docs.ltx.io/models/ltx-2-5)
3. [LTX-2.3 | LTX Documentation](https://docs.ltx.io/models/ltx-2-3/)
4. [Audio-to-Video | LTX Documentation](https://docs.ltx.io/open-source-model/usage-guides/audio-to-video)
5. [Generate video from text | LTX Documentation](https://docs.ltx.io/api-documentation/api-reference/async-video-generation/submit-text-to-video/)
6. [LiconStudio/LTX-2.5-Multiple-Subject-Reference · Hugging Face](https://huggingface.co/LiconStudio/LTX-2.5-Multiple-Subject-Reference)
7. [LTX2.5-MSR-sample-workflow-V2.json · LiconStudio/LTX-2.5-Multiple-Subject-Reference at cd24590](https://huggingface.co/LiconStudio/LTX-2.5-Multiple-Subject-Reference/blob/cd24590bab6bf0f145bcef0861db2d7ea1e8e3ea/LTX2.5-MSR-sample-workflow-V2.json)
8. [Retake video section | LTX Documentation](https://docs.ltx.io/api-documentation/api-reference/async-video-generation/submit-retake)
9. [LTX API prompting](https://docs.ltx.io/api-documentation/implementation-guides/prompting-guide)
10. [Multi-Subject Referencing in Audio-Video Models](https://arxiv.org/abs/2609.18393)
11. [LTX image-to-video endpoint](https://docs.ltx.io/api-documentation/api-reference/async-video-generation/submit-image-to-video)
12. [LTX API overview](https://docs.ltx.video/)
13. [LTX-2/packages/ltx-pipelines/docs/pipeline-selection.md at main · Lightricks/LTX-2](https://github.com/Lightricks/LTX-2/blob/main/packages/ltx-pipelines/docs/pipeline-selection.md)
14. [Lightricks/LTX-2: Official Python inference and LoRA trainer package for the LTX-2 audio–video generative model.](https://github.com/Lightricks/LTX-2)
15. [LTX-2/packages/ltx-trainer/docs/training-modes.md at main · Lightricks/LTX-2](https://github.com/Lightricks/LTX-2/blob/main/packages/ltx-trainer/docs/training-modes.md)
16. [LTX-2/packages/ltx-pipelines/docs/pipelines.md at main · Lightricks/LTX-2](https://github.com/Lightricks/LTX-2/blob/main/packages/ltx-pipelines/docs/pipelines.md)
17. [LTX-2/packages/ltx-core/README.md at main · Lightricks/LTX-2](https://github.com/Lightricks/LTX-2/blob/main/packages/ltx-core/README.md)
18. [LTX-2/packages/ltx-trainer/configs/a2a_ic_lora.yaml at main · Lightricks/LTX-2](https://github.com/Lightricks/LTX-2/blob/main/packages/ltx-trainer/configs/a2a_ic_lora.yaml)
19. [LTX-2/packages/ltx-core/src/ltx_core/model/audio_vae/audio_vae.py at main · Lightricks/LTX-2](https://github.com/Lightricks/LTX-2/blob/main/packages/ltx-core/src/ltx_core/model/audio_vae/audio_vae.py)
20. [Lightricks/ComfyUI-LTXVideo: LTX-Video Support for ComfyUI](https://github.com/Lightricks/ComfyUI-LTXVideo)
21. [LTX-Desktop/docs/models-and-loras.md at main · Lightricks/LTX-Desktop](https://github.com/Lightricks/LTX-Desktop/blob/main/docs/models-and-loras.md)
22. [LTX-2/packages/ltx-pipelines/src/ltx_pipelines/retake.py at main · Lightricks/LTX-2](https://github.com/Lightricks/LTX-2/blob/main/packages/ltx-pipelines/src/ltx_pipelines/retake.py)
23. [ComfyUI-LTXVideo/audio_only.py at master · Lightricks/ComfyUI-LTXVideo](https://github.com/Lightricks/ComfyUI-LTXVideo/blob/master/audio_only.py)
24. [Lightricks/LTX-Desktop: An open-source desktop app for generating videos with LTX models](https://github.com/Lightricks/LTX-Desktop)
25. [LTX-2/packages/ltx-pipelines/docs/multimodal-guidance.md at main · Lightricks/LTX-2](https://github.com/Lightricks/LTX-2/blob/main/packages/ltx-pipelines/docs/multimodal-guidance.md)
26. [LTX-2 model card](https://huggingface.co/Lightricks/LTX-2)
27. [LTX-2.3 model card](https://huggingface.co/Lightricks/LTX-2.3)
28. [audio_vae/config.json · Lightricks/LTX-2 at 0ebc34f6bef4e770422e54f89503a39b957a7909](https://huggingface.co/Lightricks/LTX-2/blob/0ebc34f6bef4e770422e54f89503a39b957a7909/audio_vae/config.json)
29. [LTX-2 joint audio-video model](https://arxiv.org/abs/2601.03233)

### Seedance reference and first-frame modes

1. [Dreamina Seedance 2.5 series prompt guide - BytePlus ModelArk Documentation](https://ai.byteplus.com/ark/region%3Aap-southeast-1/docs/seedance-2-5-prompt-guide)
2. [How to write better Seedance 2.5 prompts？](https://ai.byteplus.com/resources/how-to-write-better-seedance-2-5-prompts)
3. [How do I keep a consistent voice/timbre when using a reference audio, and avoid the model reading the reference content aloud | BytePlus FAQ](https://ai.byteplus.com/en/help/article/how-do-i-keep-a-consistent-voice-timbre-when-using-a-reference-audio-and-avoid-the-model-reading-the-reference-content-aloud)
4. [Dreamina Seedance 2.0 series prompt guide - BytePlus ModelArk Documentation](https://ai.byteplus.com/ark/region%3Aap-southeast-1/docs/seedance-2-0-prompt-guide)
5. [Create a video generation task - BytePlus ModelArk Documentation](https://ai.byteplus.com/ark/region%3Aap-southeast-1/docs/create-video-generation-task-api)
6. [Dreamina Seedance 2.0 series tutorial - BytePlus ModelArk Documentation](https://ai.byteplus.com/ark/region%3Aap-southeast-1/docs/seedance-2-0)
7. [Turn a Storyboard into a Consistent Video with Seedance 2.5](https://ai.byteplus.com/resources/storyboard-to-video-seedance-2-5)
8. [ByteDance launch of Seedance 2.0](https://seed.bytedance.com/en/blog/official-launch-of-seedance-2-0/)
9. [Seedance 2.0](https://seed.bytedance.com/en/seedance2_0)
10. [ByteDance introduction to Seedance 2.5 reference modes](https://seed.bytedance.com/en/blog/one-take-creation-flexible-referencing-introducing-seedance-2-5)
11. [ByteDance introduction to Seedance 1.5 Pro joint sound and vision](https://seed.bytedance.com/en/blog/sound-and-vision-all-in-one-take-the-official-release-of-seedance-1-5-pro)
12. [volcengine-go-sdk/service/arkruntime/model/content_generation.go at master · volcengine/volcengine-go-sdk](https://github.com/volcengine/volcengine-go-sdk/blob/master/service/arkruntime/model/content_generation.go)

### MiniMax H3, FastH3 and HeyGen Video 1

1. [MiniMax-H3/.agents/skills/h3-prompt-writing/references/base-en.txt at main · MiniMax-AI/MiniMax-H3](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/.agents/skills/h3-prompt-writing/references/base-en.txt)
2. [MiniMax-H3/.agents/skills/h3-prompt-writing/references/ref-en.txt at main · MiniMax-AI/MiniMax-H3](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/.agents/skills/h3-prompt-writing/references/ref-en.txt)
3. [MiniMax-H3/README.md at main · MiniMax-AI/MiniMax-H3](https://github.com/MiniMax-AI/MiniMax-H3/blob/main/README.md)
4. [docs/tutorials/video/minimax/minimax-h3-prompt-guide.mdx at main · Comfy-Org/docs](https://github.com/Comfy-Org/docs/blob/main/tutorials/video/minimax/minimax-h3-prompt-guide.mdx)
5. [app.py · FastVideo/FastH3-Omni at main](https://huggingface.co/spaces/FastVideo/FastH3-Omni/blob/main/app.py)
6. [FastVideo/FastVideo-FastH3-Omni-8-Step-V1 · Hugging Face](https://huggingface.co/FastVideo/FastVideo-FastH3-Omni-8-Step-V1)
7. [HeyGen Video 1 model contract](https://developers.heygen.com/docs/models/heygen-video.md)
8. [MiniMax video generation v2](https://platform.minimax.io/docs/api-reference/video-generation-v2-create)

### Veo generation and visual reference modes

1. [Veo 3.1 supported features](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/veo/3-1-generate)
2. [Generate videos using first and last video frames | Gemini Enterprise Agent Platform | Google Cloud Documentation](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-first-and-last-frames)
3. [Ultimate prompting guide for Veo 3.1 | Google Cloud Blog](https://cloud.google.com/blog/products/ai-machine-learning/ultimate-prompting-guide-for-veo-3-1)
4. [Generate videos from references | Gemini Enterprise Agent Platform | Google Cloud Documentation](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-references?hl=en)
5. [Generate videos from text prompts | Gemini Enterprise Agent Platform | Google Cloud Documentation](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-text?hl=en)
6. [Extend videos | Gemini Enterprise Agent Platform | Google Cloud Documentation](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/extend-videos)
7. [Best practices for generating videos | Gemini Enterprise Agent Platform | Google Cloud Documentation](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/best-practice?hl=en)
8. [Video generation prompt guide | Gemini Enterprise Agent Platform | Google Cloud Documentation](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/video-gen-prompt-guide)
9. [Google VideoGenerationModelParams](https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/rest/Shared.Types/VideoGenerationModelParams)

### Waveform copying, codecs and speech quality

1. [The ASVspoof 2017 Challenge: Assessing the Limits of Replay Spoofing Attack Detection](https://www.isca-archive.org/interspeech_2017/kinnunen17_interspeech.html)
2. [Cross-Database Evaluation of Audio-Based Spoofing Detection Systems](https://www.isca-archive.org/interspeech_2016/korshunov16_interspeech.html)
3. [A Study on Replay Attack and Anti-Spoofing for Automatic Speaker Verification](https://www.isca-archive.org/interspeech_2017/li17b_interspeech.html)
4. [An Audio Fingerprinting Approach to Replay Attack Detection on ASVSPOOF 2017 Challenge Data](https://www.isca-archive.org/odyssey_2018/gonzalezrodriguez18_odyssey.html)
5. [Analyzing and Improving Speaker Similarity Assessment for Speech Synthesis](https://www.isca-archive.org/ssw_2025/carbonneau25_ssw.html)
6. [Audio Replay Attack Detection with Deep Learning Frameworks](https://www.isca-archive.org/interspeech_2017/lavrentyeva17_interspeech.html)
7. [The effect of utterance length and content on speaker-verifier performance](https://www.isca-archive.org/eurospeech_1993/hannah93_eurospeech.html)
8. [Experimental Analysis of Features for Replay Attack Detection — Results on the ASVspoof 2017 Challenge](https://www.isca-archive.org/interspeech_2017/font17_interspeech.html)
9. [Replay Attack Detection with Complementary High-Resolution Information Using End-to-End DNN for the ASVspoof 2019 Challenge](https://www.isca-archive.org/interspeech_2019/jung19_interspeech.html)
10. [The Sub-3Sec Problem: From Text-Independent to Text-Dependent Corpus](https://www.isca-archive.org/interspeech_2025/zuo25b_interspeech.html)
11. [Benchmarking Neural Speech Codec Intelligibility with SITool](https://www.isca-archive.org/interspeech_2025/leschanowsky25_interspeech.html)
12. [audio-offset-finder/README.md at master · bbc/audio-offset-finder](https://github.com/bbc/audio-offset-finder/blob/master/README.md)

### Voice identity under different duration, language, recording and speaker conditions

1. [The SJTU System for Short-Duration Speaker Verification Challenge 2021](https://www.isca-archive.org/interspeech_2021/han21c_interspeech.pdf)
2. [ECAPA-TDNN: Emphasized Channel Attention, Propagation and Aggregation in TDNN Based Speaker Verification](https://www.isca-archive.org/interspeech_2020/desplanques20_interspeech.html)
3. [Automatic Evaluation of Speaker Similarity](https://www.isca-archive.org/interspeech_2022/deja22_interspeech.html)
4. [Evaluating and reducing the distance between synthetic and real speech distributions](https://www.isca-archive.org/interspeech_2023/minixhofer23_interspeech.html)
5. [Learning to Speak Fluently in a Foreign Language: Multilingual Speech Synthesis and Cross-Language Voice Cloning](https://www.isca-archive.org/interspeech_2019/zhang19e_interspeech.pdf)
6. [Design Guidelines for Inclusive Speaker Verification Evaluation Datasets](https://www.isca-archive.org/interspeech_2022/toussaint22_interspeech.html)
7. [SANE-TTS: Stable And Natural End-to-End Multilingual Text-to-Speech](https://www.isca-archive.org/interspeech_2022/cho22_interspeech.html)
8. [ID-LoRA: Identity-Driven Audio-Video Personalization with In-Context LoRA](https://arxiv.org/abs/2603.10256)
9. [Target Speaker Extraction for Multi-Talker Speaker Verification](https://www.isca-archive.org/interspeech_2019/rao19_interspeech.html)
10. [Analyzing Speaker Verification Embedding Extractors and Back-Ends Under Language and Channel Mismatch](https://www.isca-archive.org/odyssey_2022/silnova22_odyssey.html)
11. [SdSV Challenge 2020: Large-Scale Evaluation of Short-Duration Speaker Verification](https://www.isca-archive.org/interspeech_2020/zeinali20_interspeech.html)
12. [Our Learned Lessons from Cross-Lingual Speaker Verification: The CRMI-DKU System Description for the Short-Duration Speaker Verification Challenge 2021](https://www.isca-archive.org/interspeech_2021/qin21_interspeech.html)
13. [Identity as Presence: Towards Appearance and Voice Personalized Joint Audio-Video Generation](https://arxiv.org/abs/2603.17889)
14. [Self-Attentive Speaker Embeddings for Text-Independent Speaker Verification](https://www.isca-archive.org/interspeech_2018/zhu18_interspeech.html)
15. [ERes2NetV2: Boosting Short-Duration Speaker Verification Performance with Computational Efficiency](https://www.isca-archive.org/interspeech_2024/chen24l_interspeech.html)
16. [Cross-Lingual Speaker Verification with Domain-Balanced Hard Prototype Mining and Language-Dependent Score Normalization](https://www.isca-archive.org/interspeech_2020/thienpondt20_interspeech.pdf)
17. [Speaker Verification-Based Evaluation of Single-Channel Speech Separation](https://www.isca-archive.org/interspeech_2021/maciejewski21_interspeech.pdf)
18. [MM-Sonate: Multimodal Controllable Audio-Video Generation with Zero-Shot Voice Cloning](https://arxiv.org/abs/2601.01568)
19. [VoxCeleb: a large-scale speaker identification dataset](https://arxiv.org/abs/1706.08612)
20. [VoxCeleb2: Deep Speaker Recognition](https://arxiv.org/abs/1806.05622)
21. [VoxBlink2: A 100K+ Speaker Recognition Corpus and the Open-Set Speaker-Identification Benchmark](https://arxiv.org/abs/2407.11510)
22. [SynVox2: Towards a privacy-friendly VoxCeleb2 dataset](https://arxiv.org/abs/2309.06141)
23. [speechbrain/recipes/VoxCeleb/SpeakerRec/README.md at develop · speechbrain/speechbrain](https://github.com/speechbrain/speechbrain/blob/develop/recipes/VoxCeleb/SpeakerRec/README.md?plain=1)
24. [speechbrain/recipes/VoxCeleb/SpeakerRec/hparams/verification_ecapa.yaml at develop · speechbrain/speechbrain](https://github.com/speechbrain/speechbrain/blob/develop/recipes/VoxCeleb/SpeakerRec/hparams/verification_ecapa.yaml)
25. [speechbrain/recipes/VoxCeleb/SpeakerRec/speaker_verification_cosine.py at develop · speechbrain/speechbrain](https://github.com/speechbrain/speechbrain/blob/develop/recipes/VoxCeleb/SpeakerRec/speaker_verification_cosine.py)
26. [speechbrain/recipes/VoxCeleb/SpeakerRec/hparams/train_ecapa_tdnn.yaml at develop · speechbrain/speechbrain](https://github.com/speechbrain/speechbrain/blob/develop/recipes/VoxCeleb/SpeakerRec/hparams/train_ecapa_tdnn.yaml)

### Attribution, transcript timing and lip movement

1. [HiTZ-Aholab Speaker Diarization System for Albayzin Evaluations of IberSPEECH 2024](https://www.isca-archive.org/iberspeech_2024/souganidis24_iberspeech.html)
2. [Who Said That?: Audio-Visual Speaker Diarisation of Real-World Meetings](https://www.isca-archive.org/interspeech_2019/chung19b_interspeech.pdf)
3. [Investigating Confidence Estimation Measures for Speaker Diarization](https://www.isca-archive.org/interspeech_2024/chowdhury24_interspeech.html)
4. [Intelligent Voice Speaker Recognition and Diarization System for IberSpeech 2022 Albayzin Evaluations Speaker Diarization and Identity Assignment Challenge](https://www.isca-archive.org/iberspeech_2022/shrestha22_iberspeech.html)
5. [The blame game: performance analysis of speaker diarization system components](https://www.isca-archive.org/interspeech_2007/huijbregts07_interspeech.html)
6. [Developing On-Line Speaker Diarization System](https://www.isca-archive.org/interspeech_2017/dimitriadis17_interspeech.html)
7. [WhisperX: Time-Accurate Speech Transcription of Long-Form Audio](https://arxiv.org/abs/2303.00747)
8. [VideoReTalking: Audio-based Lip Synchronization for Talking Head Video Editing In the Wild](https://arxiv.org/abs/2211.14758)
9. [Benchmarking Diarization Models](https://arxiv.org/abs/2509.26177)
10. [pyannote.audio: neural building blocks for speaker diarization](https://arxiv.org/abs/1911.01255)
11. [LPIPS-AttnWav2Lip: Generic Audio-Driven lip synchronization for Talking Head Generation in the Wild](https://arxiv.org/pdf/2602.00189)
12. [Word Error Rate Definitions and Algorithms for Long-Form Multi-talker Speech Recognition](https://arxiv.org/abs/2508.02112)
13. [speechbrain/recipes/AMI/Diarization/README.md at develop · speechbrain/speechbrain](https://github.com/speechbrain/speechbrain/blob/develop/recipes/AMI/Diarization/README.md)
14. [End-to-End Neural Diarization: Reformulating Speaker Diarization as Simple Multi-label Classification](https://arxiv.org/abs/2003.02966)
15. [End-to-End Neural Speaker Diarization with Permutation-Free Objectives](https://arxiv.org/abs/1909.05952)
16. [Improving End-to-End Neural Diarization Using Conversational Summary Representations](https://arxiv.org/abs/2306.13863)
17. [The Impact of Automatic Speech Transcription on Speaker Attribution](https://arxiv.org/pdf/2507.08660)
18. [pyannote/pyannote-audio: Neural building blocks for speaker diarization: speech activity detection, speaker change detection, overlapped speech detection, speaker embeddin](https://github.com/pyannote/pyannote-audio)
19. [3D-Speaker/egs/3dspeaker/speaker-diarization/README.md at main · modelscope/3D-Speaker](https://github.com/modelscope/3D-Speaker/blob/main/egs/3dspeaker/speaker-diarization/README.md)
20. [SCTK/doc/sclite.htm at master · usnistgov/SCTK](https://github.com/usnistgov/SCTK/blob/master/doc/sclite.htm)
21. [meeteval/doc/tcpwer.md at main · fgnt/meeteval](https://github.com/fgnt/meeteval/blob/main/doc/tcpwer.md?plain=1)
22. [meeteval/README.md at main · fgnt/meeteval](https://github.com/fgnt/meeteval/blob/main/README.md)
23. [meeteval/doc/algorithms.md at main · fgnt/meeteval](https://github.com/fgnt/meeteval/blob/main/doc/algorithms.md)

<details><summary>Search log (131 queries)</summary>

- Lightricks LTX API LTX-2 site:docs.ltx.video audio to video input soundtrack duration
- Lightricks LTX API LTX-2 site:docs.ltx.video image to video audio generation endpoint
- Lightricks LTX API LTX-2 site:docs.ltx.video video retake audio start time
- Lightricks LTX API LTX-2 site:docs.ltx.video text to video camera audio prompt
- Lightricks LTX API LTX-2 site:docs.ltx.video model versions pro fast capabilities
- Lightricks LTX API LTX-2 site:docs.ltx.video audio to video sync natural dialogue
- Lightricks LTX API LTX-2 site:docs.ltx.video local workflows audio conditioning ComfyUI
- Lightricks LTX API LTX-2 site:docs.ltx.video prompting guide dialogue speaker accent
- Lightricks LTX API LTX-2 site:docs.ltx.video video extend continuity audio
- Lightricks LTX API LTX-2 site:docs.ltx.video keyframe interpolation audio input
- Lightricks LTX API LTX-2 site:docs.ltx.video reference to video elements identity
- Lightricks LTX API LTX-2 site:docs.ltx.video API reference supported resolution
- LTX-2 Lightricks site:github.com/Lightricks audio to video A2VidPipeline
- LTX-2 Lightricks site:github.com/Lightricks audio conditioning audio latent workflow
- LTX-2 Lightricks site:github.com/Lightricks IC LoRA multi speaker reference voice
- LTX-2 Lightricks site:github.com/Lightricks audio VAE sample rate encoding LTX-2
- LTX-2 Lightricks site:github.com/Lightricks LTX-Desktop audio video workflow
- LTX-2 Lightricks site:github.com/Lightricks audio retake pipeline
- LTX-2 Lightricks site:github.com/Lightricks distilled pipeline image conditioning
- LTX-2 Lightricks site:github.com/Lightricks ComfyUI LTXVideo audio nodes
- LTX-2 Lightricks site:github.com/Lightricks multishot scene direction
- LTX-2 Lightricks site:github.com/Lightricks STG audio video guidance
- Seedance BytePlus ModelArk site:docs.byteplus.com reference_audio role audio url Seedance 2.0
- Seedance BytePlus ModelArk site:docs.byteplus.com multimodal reference duration limits
- Seedance BytePlus ModelArk site:docs.byteplus.com generate audio true native dialogue text
- Seedance BytePlus ModelArk site:docs.byteplus.com video generation create content audio
- Seedance BytePlus ModelArk site:docs.byteplus.com video generation query resulting file
- Seedance BytePlus ModelArk site:docs.byteplus.com reference video speaker dialogue prompting
- Seedance BytePlus ModelArk site:docs.byteplus.com first last frame audio exclusions
- Seedance BytePlus ModelArk site:docs.byteplus.com fast model capability reference
- Seedance BytePlus ModelArk site:docs.byteplus.com audio inputs supported formats
- Seedance BytePlus ModelArk site:docs.byteplus.com dialogue speaker lip movements prompting
- Seedance BytePlus ModelArk site:docs.byteplus.com Seedance 1.5 audio native speech
- Seedance BytePlus ModelArk site:docs.byteplus.com reference image subject binding
- Seedance BytePlus ModelArk site:docs.byteplus.com seedance content generation task parameters
- Seedance BytePlus ModelArk site:docs.byteplus.com model versions features audio
- Google Veo site:cloud.google.com/vertex-ai generate video audio dialogue prompting Veo 3.1
- Google Veo site:cloud.google.com/vertex-ai Veo model reference image audio inputs
- Google Veo site:cloud.google.com/vertex-ai video first and last frames Veo
- Google Veo site:cloud.google.com/vertex-ai extend video audio voice continuity
- Google Veo site:cloud.google.com/vertex-ai Veo negative prompt audio terms
- Google Veo site:cloud.google.com/vertex-ai Veo prompt guide dialogue colon
- Google Veo site:cloud.google.com/vertex-ai Veo 2 model reference supported features
- Google Veo site:cloud.google.com/vertex-ai Veo 3 fast 001 audio native
- Google Veo site:cloud.google.com/vertex-ai Veo 3.1 fast reference images specifications
- Google Veo site:cloud.google.com/vertex-ai video generate API generateAudio parameters
- Google Veo site:cloud.google.com/vertex-ai retrieve long-running operation video
- Google Veo site:cloud.google.com/vertex-ai aspect ratio sound Veo
- Veo site:ai.google.dev Gemini API video guide dialogue native audio
- Veo site:ai.google.dev video generation SDK audio prompts Veo 3
- Veo site:ai.google.dev video extension output constraints
- Veo site:ai.google.dev Veo reference images capability fast
- Veo site:ai.google.dev Veo 3.1 model details
- Veo site:ai.google.dev Veo 2.0 model details
- MiniMax Hailuo site:platform.minimax.io Hailuo H3 reference audio generation guide
- MiniMax Hailuo site:platform.minimax.io video generation reference subject model audio input
- MiniMax Hailuo site:platform.minimax.io image to video API first last frame
- MiniMax Hailuo site:platform.minimax.io text to video API model support
- MiniMax Hailuo site:platform.minimax.io subject reference video API
- MiniMax Hailuo site:platform.minimax.io video generation task query
- MiniMax Hailuo site:platform.minimax.io multimodal video agent reference voice H3
- MiniMax Hailuo site:platform.minimax.io voice cloning reference file transcript
- MiniMax Hailuo site:platform.minimax.io speech synthesis voice pronunciation dictionary
- MiniMax Hailuo site:platform.minimax.io voice management list voices
- HeyGen site:docs.heygen.com video agent reference audio voice speaker
- HeyGen site:docs.heygen.com avatar video audio_url audio_asset_id
- HeyGen site:docs.heygen.com upload audio assets voice source
- HeyGen site:docs.heygen.com create avatar video v2 voice id
- HeyGen site:docs.heygen.com create video v3 video agent assets
- HeyGen site:docs.heygen.com audio to video lip sync avatar iv
- HeyGen site:docs.heygen.com voice cloning add voice sample
- HeyGen site:docs.heygen.com list voices language accent voice id
- HeyGen site:docs.heygen.com video translation proofread transcript
- HeyGen site:docs.heygen.com translate video speaker number lip sync
- HeyGen site:docs.heygen.com video status generation results
- HeyGen site:docs.heygen.com video assets audio file upload
- HeyGen site:docs.heygen.com video avatar voices custom motion
- site:huggingface.co/Lightricks LTX LTX-2.3 audio conditioning model card
- site:huggingface.co/Lightricks LTX LTX-2 audio VAE model card
- site:huggingface.co/Lightricks LTX LTX 2.3 distilled LoRA audio generation
- site:huggingface.co/Lightricks LTX IC-LoRA audio motion adapters
- site:huggingface.co/Lightricks LTX LTX2 spatial upscaler model
- site:huggingface.co/Lightricks LTX LTX-Video 13B audio capability
- speech evaluation site:isca-archive.org ECAPA-TDNN speaker verification channel
- speech evaluation site:isca-archive.org speaker verification short utterance duration
- speech evaluation site:isca-archive.org speaker similarity synthetic speech evaluation speaker embeddings
- speech evaluation site:isca-archive.org ASVspoof replay attack evaluation
- speech evaluation site:isca-archive.org speaker attributed word error rate multi talker
- speech evaluation site:isca-archive.org diarization error rate speaker confusion
- speech evaluation site:isca-archive.org multilingual speech synthetic speaker similarity
- speech evaluation site:isca-archive.org Short duration speaker verification VoxCeleb
- speech evaluation site:isca-archive.org speech intelligibility STOI
- speech evaluation site:isca-archive.org speaker embeddings cross language verification
- speech evaluation site:isca-archive.org speaker verification overlapping speech
- speech evaluation site:isca-archive.org short duration text-independent speaker verification
- speech audio identity site:arxiv.org LTX-2 joint audio video generation
- speech audio identity site:arxiv.org multi subject referencing voice audio video generation MSR LTX
- speech audio identity site:arxiv.org Whisper robust speech recognition multilingual
- speech audio identity site:arxiv.org VoxCeleb2 speaker verification dataset
- speech audio identity site:arxiv.org WavLM speaker verification representation
- speech audio identity site:arxiv.org pyannote.audio speaker diarization speaker embeddings
- speech audio identity site:arxiv.org WhisperX time aligned transcription
- speech audio identity site:arxiv.org SyncNet out of time lip sync
- speech audio identity site:arxiv.org VideoReTalking lip synchronization identity
- speech audio identity site:arxiv.org EEND end to end neural diarization
- speech audio identity site:arxiv.org multi speaker word diarization error rate cpWER
- speech audio identity site:arxiv.org audio fingerprint landmark Wang Shazam
- speaker audio evaluation site:github.com speechbrain speaker verification ECAPA VoxCeleb
- speaker audio evaluation site:github.com pyannote audio speaker diarization overlapping
- speaker audio evaluation site:github.com NIST SCTK sclite word error corresponding transcript
- speaker audio evaluation site:github.com m-bain WhisperX forced phoneme alignment
- speaker audio evaluation site:github.com audfprint landmarks audio fingerprint D Ellis
- speaker audio evaluation site:github.com bbc audio offset finder correlation
- speaker audio evaluation site:github.com nomadkaraoke audio-separator vocals dialogue isolated
- speaker audio evaluation site:github.com ufal whisper_streaming timestamps
- speaker audio evaluation site:github.com facebookresearch fairseq wav2vec speaker
- speaker audio evaluation site:github.com fgnt meeteval time constrained minimum permutation WER
- site:ai.byteplus.com Seedance 2.5 prompt guide reference voice dialogue speaker @Audio
- site:docs.byteplus.com create video generation task audio_url reference Seedance 2.0
- site:seed.bytedance.com Seedance audio multimodal dialogue 2.0
- site:platform.minimax.io/docs/api-reference/video-generation-v2-create voice reference video H3
- site:developers.heygen.com/docs/models/heygen-video voice audio inputs video
- site:developers.heygen.com voice audio inputs video generation assets models Heygen Video 1
- site:docs.ltx.io submit audio-to-video use original audio audio_uri duration
- site:huggingface.co/LiconStudio LTX multiple subject reference audio LTX 2.5 MSR
- site:github.com/MiniMax-AI/MiniMax-H3 reference audio prompt speaking IDs
- site:huggingface.co/FastVideo FastH3 Omni audio samples dialogue
- site:ai.google.dev/gemini-api/docs/video Veo audio dialogue input reference images
- site:github.com/volcengine/volcengine-python-sdk reference_audio contents generations tasks
- site:docs.ltx.io retake audio duration scene audio soundtrack
- site:developers.heygen.com asset IDs generate video text voice reference audio

</details>
