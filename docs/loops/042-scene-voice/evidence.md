# Local audio and routing evidence

The labels test whether source audio was replayed. They do not label the identity of newly synthesized speakers.

| Recordings | Cases | TP | TN | FP | FN | Accuracy |
|---|---:|---:|---:|---:|---:|---:|
| Development, first pass | 132 | 57 | 66 | 0 | 9 | 93.18% |
| Same 33 recordings, revised detector | 132 | 65 | 66 | 0 | 1 | 99.24% |
| Seven other recordings, byte-disjoint from development | 28 | 13 | 14 | 0 | 1 | 96.43% |

Run `node docs/loops/042-scene-voice/benchmark.mjs <voice.wav> ...` with canonical character samples from insight, mochi_bo2 and ears-up-club for development. The holdout uses mochi_bo, ttalkkakman and gilla after excluding recording hashes seen in development. Recordings shorter than 3.5 seconds are excluded. Each recording produces four cases: full AAC copy with gain and delay, a 1.09-second filtered AAC excerpt, the next recording, and a non-overlapping time interval of the same recording. Both remaining misses were filtered excerpts. The four variants per recording are correlated. The test does not measure paraphrases, synthesized imitations or perceived voice identity.

## EP01

Recompiled scenes 1–4 with `planVideo({episode,sceneNo,requestId:'offline-voice-evaluation',maxCostUsd:0},false)`. All plans carried both character IDs, the numbered slots and the submitted reference digest. Scene 2 warned on the friend's four-word overlap. Scene 3 warned on two Bơ lines. These historical transcripts were explicitly marked as unverified sidecars.

Applied the built checker to the actual delivered take and each cast member's submitted WAV using the signed plan's input digest.

| Take | Finding | Start | Matched duration | Correlation |
|---|---|---:|---:|---:|
| ep01-rev-sc02-01 | Friend, full reference | 0.00 s | 3.0405 s | 0.982 |
| ep01-v2-sc02-02 | Friend, partial reference | 0.32 s | 0.64 s | 0.989 |
| ep01-rev-sc03-01 | No waveform match | — | — | — |
| ep01-rev-sc04-01 | Mochi, partial reference | 0.48 s | 0.64 s | 0.992 |

No provider render or human listening experiment was performed. Detection does not clear the voice-identity review on the third scene.

A temporary episode containing the actual scene 2 delivered MP4, receipt, submitted reference paths and signed plan (rebound to that directory) also passed the public video_status workflow. check_voice reported the full reference at time zero, compare_dialogue returned seven insertions, zero deletions and zero substitutions on the archived ASR transcript, select_take retained the requested candidate, and both voice sample players were present in the exported candidate data. The episode used for production was not selected or edited by this test.

After the fourth-round review, a second temporary episode copied both real scene 2 MP4s. Preflight rejected the newer file when a stale renderedFile and the manifest both requested it. With that fallback removed, the emitted source map named the selected MP4 with SHA256 c8f625ee99ebefdb61e47583166eb9ea71154448e3e695ae90508c06f2a9e05b.
