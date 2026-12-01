# Model-specific voice checks

The accepted voice-continuity rubric still applies. Exercise the public video plan and delivery review for reference, recorded and explicitly generated speech. Require the full server suite and skill lint to pass and an independent score of at least 95 with zero critical defects. Keep media measurements separate from this software score.

The [source review](../../research/2026-12-01-model-voice-continuity/README.md) compares provider contracts and evaluation methods.

## Reproduction

- The reference replay detector matched 27 of 28 labeled examples from seven held-out recordings in the [original study](evidence.md).
- Using the same seven byte-disjoint recordings, run `node docs/loops/042-scene-voice/benchmark-supplied.mjs <wav> ...`. Re-encoding and a gain change preserve the recorded performance. Substituting a different recording, muting its middle or delaying the performance changes it. The supplied-track checker classified all 35 cases correctly, with 14 preserved tracks and 21 changed tracks. These transformations share recordings. They do not measure perceptual identity or lip sync.
- Six archived GenAI LTX outputs still had their original pinned samples and delivery files available for this check. Three were MSR requests (`ep04-s0007-v1-native-sound`, `ep04-s0002-v2`, `ep04-s0008-v1-native-sound`). Three used the scene endpoint (`ep14-sc10-bo-speaks-rear-ots-v2`, `ep14-sc10-soft-window-v1`, `ep00-ltx-sc06-1044x1856-t01`). Every check returned an empty match list and an empty unresolved list. There is no human label for their speaker similarity.
- The provider contract tests inspect the LTX, Veo, HeyGen, Seedance and MiniMax request formats locally. No new video job, external upload or charge was required.

## Upgrade review

The independent review of c555e332 scored 94/100 and reproduced an unchanged LTX scene failing to save a retake. The added voice instructions changed the prompt while the old lock still required its previous digest. LTX MSR and Seedance reference now retain that lock and use a separate compiler-version lock for new takes. Regression cases check both a successful upgrade and rejection of a competing digest in the new version.

Three archived single-shot LTX MSR plans also stored their words only in the signed prompt. The reader recovers each ordered turn when both occurrences of its picture and audio indices agree with a unique signed speaker. It declines ambiguous scripts. The six archived LTX manifests now yield seven turns in total.
