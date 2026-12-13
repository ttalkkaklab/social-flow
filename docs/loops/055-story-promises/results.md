# Review results

Each verifier began in a fresh session with the same [rubric](loop.md). The separate [blind reading](audience.md) used five audience texts. The authoring receipts in the contract tests use synthetic accounts.

| Round | Score | P0 | Change after the verdict |
|---|---:|---:|---|
| [1](verify-1.md) | 75 | 2 | Recheck prior story and board evidence, reject invalid parent reads, check order within events and remove private speaker IDs from the audience export. Show a disputed reason and a single interactive section. |
| [2](verify-2.md) | 90 | 2 | Exclude CTA and branding from the supporting shots, compare speech and action in performance order, and select the graphic beats or recording description for the blind export. |
| [3](verify-3.md) | 90 | 1 | Preserve narrow citations for adapted actions and check the order of translated observations. Return the requested stage on completion and mark empty boards as pending. |
| [4](verify-4.md) | 92 | 1 | Compare the speaker and intended listener across the entire speech span. Flag a conflicting legacy shot pair once when the wording of the question matches. |
| [5](verify-5.md) | 92 | 0 | Detect repeated or skipped speech groups. Stop an audience read if authored actions conflict with a recording or graphic. Escape markup in the visible question. |
| [6](verify-6.md) | **96** | **0** | Verified the correction for a quote that starts on the second shot of a spoken line. Checked empty lines and a full quote spanning both shots. |

## What passed

The sixth reader awarded 34/35 for writing and evidence, 20/20 for serial continuity, 19/20 for independent interpretation, 14/15 for tools and review, and 9/10 for regressions and scope. The score evaluates the plugin's handling of planned material. It does not estimate retention, the quality of a finished episode or the truth of a reader's interpretation.

- New regression cases cover missing and swapped quotes, adaptation, speech order, cast, listener, CTA, readings, sibling revisions, dispute propagation and an arc over three episodes. The workflow test substitutes the Blender previz prerequisite in its own process to isolate text handoffs.
- In a disposable installation, the stdio MCP client checked the advertised schema, an inline reading, file validation, a prefix, an invented plant, draft and dialogue previews, glossary, storyboard reads and warnings. A Korean bus example returned the fare, choice, cost of walking and the next question about a sudden stop. The comparison stayed unreviewed without a separate promise reading.
- The coordinator rendered the Story tab and its shot destination in headless Chrome through the repository capture script. The shot carried all three role labels. Two legacy notes in the fixture produced a single warning for the conflicting question and preserved the unrelated plant.
- All probes used disposable projects. The tests never authorize production, publishing or access to a channel's live media.

## Remaining limitation

A board with zero shots shows pending. During partial direction, a later planned shot without a card can already produce a missing-evidence warning. The warning clears when the performance is present. It does not block a draft or grant credit. The coordinator still needs to establish the intended predecessor of a serial and obtain an actual independent reading.
