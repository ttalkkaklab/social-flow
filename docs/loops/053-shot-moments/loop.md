# One camera run with multiple acting references

2026-12-12. Fixed before implementation. Baseline bc2520bf.

### Scope correction, 2026-12-13 KST

The user separated plugin work from production, then requested EP03 after the
plugin is complete. In this release gate all references below to EP03 and its
URL mean a complete isolated episode fixture at its original path. Test its
story, words, staging, ordered references, edits, approvals and read-back there.
Keep the original weights, thresholds and failure rules. Exclude production
episodes from the plugin tests. The actual EP03 production follows deployment.

When one uninterrupted performance fits in 14 seconds, keep it in one shot.
Let the shot carry the pictures that explain its action. Keep intentional cuts.
Use that rule to direct all of EP03 at its existing review URL. Preserve the
original story, dialogue, production records and source assets.

## Exit criteria

Run `cd server && npm run check` and `node skills/platform-guide/references/skill-lint.js`
from their respective directories. Verify the built plugin, an isolated board
through real handlers, and the existing EP03 review page. Require all checks
to pass, zero critical defects and an independent adversarial score of at least
95/100. Re-run after fixes. The score covers software and the storyboard.
It cannot rate a future model's execution, acting or audio.

## Frozen rubric

| Criteria | Points | Evidence to inspect |
| --- | ---: | --- |
| Spec conformance | 40 | 10 for true cuts, uninterrupted camera work, multi-sentence delivery, unknown timing and the inclusive 14 s limit. 10 for ordered acting moments, distinct pose pictures and correct local projection. 10 for preview, binding, input limits, approvals and review. 10 for the whole EP03 story, dialogue, staging, references, edit decisions and safe in-place use. |
| Test integrity | 30 | 10 for real authoring, plan and review paths with isolated inputs. 10 for adversarial missing, duplicated, stale, unsupported, concurrent and boundary cases. 10 for clean build, full suite, lint and a reproducible episode read-back. |
| Quality | 30 | 10 for shared ownership rules and consistent schemas across surfaces. 10 for compatibility, data integrity and scope. 10 for clear instructions, human-readable review, bundle parity and maintainability. |

Critical defects include losing words or story events, silently introducing a
cut within an uninterrupted performance, submitting a plan with a missing
required reference, changing or reusing incompatible approvals, bypassing a
take limit, damaging existing media or replacing the requested review URL.
Score from observed evidence. Record unverified claims and the smallest
reproducing counterexamples. Use no paid media calls for the test suite.
