# Adversarial review of character memory

Antigravity CLI reviewed supplied design text in fresh plan sessions. It had no production files or repository inspection task. These are proposed acceptance tests. None establishes runtime correctness.

## Round 1 · d1e0ba62-8e9c-4f57-8b29-b59001a94e7f

The initial proposal stored state, events, knowledge, relationships and unresolved threads in five files per character.

| Severity | Counterexample | Expected result after revision |
| --- | --- | --- |
| High | A sees B take a key in E1. In E3 only C learns the key was a decoy. | A can cite E1 in E2. C's revelation changes neither A's belief nor the E2 view. |
| High | An author changes a character sheet for E5. | Replay E2 with the exact E2 sheet bytes and unchanged historical review. |
| Medium-high | A legacy episode has no knowledge annotations. | Unverified coverage cannot disprove a secret or close a promise. Require a sourced baseline for reliance. |
| High | Removing an argument affects both speakers and a later promise. Crash midway. | Readers see one complete edition. Reject dangling references before switching editions. |
| Medium-high | E5 cites an E4 draft while E4 changes. | Refuse E5 acceptance until rebase and fresh review against the accepted E4. |

A single series pointer replaces the proposed swap of multiple character directories. This gives every reader one edition to pin.

## Round 2 · 196b396d-34ff-450d-9dbf-1112a885ba15

| Severity | Counterexample | Expected result after revision |
| --- | --- | --- |
| Critical | E5 introduces a flashback where A learned a secret before E2. | Block simple append. Revalidate E2 onward in the corrected edition. Preserve the original E2 and withhold the reveal from the E2 audience. |
| Critical | A recut mutes the sentence B relied on. Script and board hashes match. | Invalidate candidate review and reject B's later reliance without another source. |
| High | E11 calls a meeting the first despite gaps in E1–10. | Show incomplete coverage. Require independent evidence before accepting the first-meeting claim. |
| High | A sheet now names the person behind an alias. | Preserve the same actor's own experiences across personas. Hide the link from observers until their own revelation event. |

## Local migration example

A standalone scenario check of Isekai Minimap E2 and E4 found 105 and 62 missing knowledge classifications respectively. E3 had 56 checks with no structural findings. These counts describe annotations only. They cannot establish who knows a particular secret or whether a cut was approved. Seed only reviewed claims needed for the next episode. Leave remaining coverage visibly incomplete.

## Round 3 · 5b6efa95-3a81-495b-bc9e-2704de3842c8

| Severity | Counterexample | Expected result after revision |
| --- | --- | --- |
| High | B fulfills a promise without A knowing. | Compare A's complete role prompt before and after hidden fulfillment. It must remain identical. |
| High | A flashback predates an identity edit accepted in the current episode. | Select the identity by causal interval even during a fork replay. |
| High | A knows the masked visitor and the prince separately. B learns the link. | Bind acquisition persona and actor. B alone can connect the two descriptions. A retains separate references. |

The query contract addresses these findings. The final changes have not received a fourth independent review.
