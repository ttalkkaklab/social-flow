# Adversarial design review • 2026-12-16

Two independent read-only sessions reviewed the [design](blueprint.md). One challenged source integrity, authority, charging and actual execution paths. The other challenged dramatic clarity, timing and false rejections. Each re-read revisions in its own session. Neither rendered footage, ran a browser or certified a working implementation. The target is at least 95 from each session, with the critical cap in section 10. Scores are judgments against a rubric, not probabilities or a quality score for EP03.

| Revision | Integrity | Film | Lower score | Result |
| --- | ---: | ---: | ---: | --- |
| 1 | 92 | 93 | 92 | Revise. Concurrent attempts exposed a critical gap. |
| 2 | 97 | 97 | 97 | Target met. Refine timing, disclosure and final checks. |
| 3 | 100 | 99 | 99 | Target met. No critical bypass identified in the proposed rules. |

| Final dimension | Maximum | Integrity | Film |
| --- | ---: | ---: | ---: |
| Source and causal integrity | 25 | 25 | 25 |
| Cinematic specificity | 20 | 20 | 20 |
| Route coverage | 20 | 20 | 20 |
| Playback and trust | 15 | 15 | 14 |
| Reference policy | 10 | 10 | 10 |
| Positive controls and feasibility | 10 | 10 | 10 |

## Findings that changed the design

1. Two workers could spend the same grant through different request IDs. The revised design issues one durable slot per authorized attempt and tests crash recovery. Someone who knew the original answer could self-confirm a vague reading. The exposure ledger separates intake, prompt and playback. Conversion preserves the single continuous v2 shot without the conflicting legacy flag.
2. Fixed contact wording rejected chases and sustained interactions. Actor intervals now distinguish simultaneous cues and overlapping responses. A sound-led event can pass with verified audio. A visible cause cannot be rescued by narration. Verified variable-rate footage may pass on compatible routes.
3. The last editor read could precede a competing change. A conditional activation or safe hold is mandatory. A reader could infer a hidden cause in hindsight. Seal answers at the intended reveal boundaries. Distinguish cues actually delivered to the provider from a local voice pin. See A13–A21 and the [examples](examples.md).

## Residual deduction and implementation acceptance note

The film reviewer deducted one point because hiding subtitles for a blind pass can miss an identity leak on a public optional subtitle track. Keep the unassisted visual pass. As a required extension of A20, repeat the reveal check on every released subtitle, caption and localized track against the actual cut, including the first speaker label. Hide only reviewer aids during those checks. A label naming a concealed speaker before the reveal blocks that release. A neutral cue followed by the name at the intended reveal passes. This additional note was written after scoring. No points were added.

## Reproducibility

Reviewed blueprint SHA-256 values in order

- 2fb9fa4376b037cf0d4ad7f7b4975989b3ef539520cb3ae07ce86879cdeb55e6
- fca6de4ff35671ee48780a40db2d5507ea2ccd29d36dd634a9e280bbc166a2c8
- 130c72e886ba96dd5929db3f29734c2b58ee36491701989c2b61ec0800276a6b

Revisions 2 and 3 included examples.md at e4a04c2304f63f0694e47b2c9ce78e044227b517027c7e750aef0ef7c41be8ad. Earlier drafts are superseded. Independent review authority, guarded editor submission and player evidence are design dependencies. Verify all three against the actual host before promising unattended operation. The 21 acceptance cases are specifications, not passing test results.
