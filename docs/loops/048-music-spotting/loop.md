# Scene music spotting and delivery

Update Social Flow so the audience's knowledge drives cue placement. Use ACE for new music, keep performed scene sound in video, measure the audible excerpt and distinguish an audited master from an unsupported music claim.

The target is 95/100 with no critical defect. The verifier scores independently from zero.

| Criterion | Points | Evidence |
|---|---:|---|
| Reachable capabilities | 40 | Eight each for deliberate scope and viewpoint, ACE and scene-sound ownership, returning musical roles and sources, excerpt gain, and file-bound final-cut and listening evidence. A missing capability is critical. |
| Objective checks | 25 | All points for a passing server check and skill lint. A failure is critical. |
| Regression coverage | 15 | Three per capability exercised by a meaningful automated test. |
| Code quality | 10 | Deduct two per demonstrated correctness or maintainability issue. |
| Compatibility and scope | 10 | Clean legacy reads and no unrelated edits, five each. |

Check the installed package separately with a fresh MCP process. The rating covers the plugin behavior and does not measure audience taste.

## Result

| Independent review | Score | Critical defects |
|---|---:|---:|
| [1](verify-1.md) | 83 | 1 |
| [2](verify-2.md) | 92 | 1 |
| [3](verify-3.md) | 93 | 0 |
| [4](verify-4.md) | 97 | 0 |

The 0.136.0 candidate passed the 95-point target. The complete server check passed all 1,673 tests. The skill checker passed 17 rules across 39 skills. A four-second temporary video used two seconds of a hash-verified, previously downloaded ACE track at −30.21 LUFS against a −30 LUFS target. This exercise used a local copy of the media. Fresh generation and an audience listening test were outside the measured score.
