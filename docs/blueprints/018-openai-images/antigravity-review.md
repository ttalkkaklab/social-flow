# Antigravity design review and changes

**2026-12-22** · [Design](blueprint.md) · [Current implementation](implementation.md) · [Earlier independent review](review.md)

The initial review found deployment blockers. This record distinguishes the independent assessments from local tests and engineering decisions. No review issued blanket release approval.

## Sessions

| Antigravity conversation | Material | Result |
| --- | --- | --- |
| `57098458-4fff-4465-b9e6-5b81ba9a746d` | Blueprint, contracts and migration | Initial print timed out. Resumed in the same session with the design supplied inline. The completed response identified five issues including two explicit deployment blockers. |
| `d947492c-8272-4a47-b4cd-8ec0603d3056` | Independent design excerpt, followed by state, job and batch source | Five risks in the first pass. A timed-out code review was resumed. The completed review identified three groups of race, recovery and disclosure defects. |
| `e72db33a-23f2-417a-9d08-c87e3ad5d8f6` | Revised concurrency, billing and recovery design, then the exact lock helper | Raised two P1s. The reviewer accepted the pre-POST journal gate, requested evidence of descriptor lifetime, then marked that remaining P1 resolved after reading the actual synchronous helper. This last verdict covers those two findings only. |

## Findings and disposition

| Risk | Implemented decision | Evidence |
| --- | --- | --- |
| A v1 process loses its billed reply during an in-place upgrade | Refuse the first v2 transaction while v1 work is submitting, pending or uncertain. Back up v1 and preserve job history under the state lock. | Interleaved old writer and new reservation in [job tests](../../../server/test/openai-job.test.mjs). |
| An unconfigured GPT tool spends outside policy | Both compatibility tools require a managed context. The router checks the saved model, spending authorization and reservation before dispatch. | External save path rejected without a network call. |
| Dropped synchronous reply can block the only slot forever | Require operator evidence and a stopped executor before closing an uncertain unqueryable attempt while retaining the reservation. No paid retry. | Pre-header failure, duplicate rejection and later independent request. |
| Provider omits a model echo | Report an unverified model when omitted. Quarantine an explicit conflicting model. The outer Responses model never substitutes for image identity. | Successful payload without an echo and mismatch case. |
| Reordering an edit can change the meaning of a numbered prompt | Require the target at index zero. The shot composer assigns target and guide numbers before composing prompt text. Require an explicit Responses edit action. | Invalid target order and [storyboard integration](../../../server/test/storyboard.test.mjs). |
| Offline planning cannot verify mutable URLs | Reject raw URLs. Accept original local bytes, data URLs or a project-scoped file registered against identical local bytes. Keep caller-owned files out of deletion. | File registration and blocked URL tests. |
| Auto options and secondary models may exceed the estimate | Enforce per-output floors for multiple candidates, a separate secondary reservation, a mainline token ceiling, approved authors and the overall budget. Preserve unknown charges. | Underfunded group rejected. A reservation remains an estimate. |
| Batch starves foreground work or bills a partial split | Separate the live and Batch item limits under a common budget. Claim all independent children together or refuse. | Batch of two at foreground concurrency one, no automatic subdivision. |
| Crash after either upload or batch submission | Persist upload intent and use a digest filename. Persist the input file ID and `submissionStarted` before the batch POST. Paginate both resource lists. Adopt a unique matching batch. Abandonment requires evidence that a batch POST could never have occurred. | Lost upload and lost batch acknowledgement tests, including a second page. |
| Simultaneous refresh, cancel, publish and abandon | Use a kernel lock per resource. A brief state transaction protects accounting. Save a private delivery before settlement. Exclusive publication compares hashes when another writer created the destination first. | Paused submission rejects concurrent mutations. Paid output survives a busy state writer. |
| A stale process identifier prevents recovery | Keep the locked open file description in Node. Python obtains the nonblocking lock and exits synchronously before the callback. A process death releases the descriptor. | [Cross-process SIGKILL regression](../../../server/test/openai-input.test.mjs) and final focused Antigravity verdict. |
| Private metadata leaks or candidate zero appears selected | Parse allowlisted numeric usage and safe identifiers. Drop provider messages. Keep singular output fields null on unselected multi-output jobs and verify all candidates on replay. | [Wire tests](../../../server/test/openai-transport.test.mjs), [job tests](../../../server/test/openai-job.test.mjs) and [panel selection](../../../server/test/character-panel.test.mjs). |

## Decisions that differ from review suggestions

- No reliance on undocumented provider idempotency behavior. A local claim blocks duplicate submissions, including when acknowledgement is lost.
- Missing Batch lines do not establish zero cost. Preserve their reservations until verified billing evidence arrives. Zero is recorded for a confirmed abandoned upload only when the batch POST was never attempted.
- The plugin retains typed usage counters for accounting. Free-form provider text, private continuation values and image bytes stay out of public receipts.
- The supported locking scope is a trusted local POSIX filesystem. Network filesystems, multiple hosts and power-loss durability were outside the final lock review.

## Verification boundary

The server suite, contract fixtures and skill lint exercise local behavior. Simulated replies cover both Images transports, Responses, streaming, media validation, storage and recovery. They cannot prove project entitlements, provider invoice totals, actual retention or visual quality. No real OpenAI image, file or Batch request was issued for this change.

## Local checks on December 22

| Check | Observed outcome |
| --- | --- |
| `npm --prefix server run check` | 2,219 passing, 0 failures and 0 skips. The full suite began before the last lock and result-envelope refinements. |
| Focused tests after the final rebuild | 122 passed across the OpenAI, image, adapter, profile, sheet and MCP contracts, including new crash and recovery tests. Three targeted panel and storyboard checks passed separately. These counts overlap the full suite. |
| `node skills/platform-guide/references/skill-lint.js` | 19 rules passed across 42 skills. |
| Draft 2020-12 schema and runtime | All 51 structural examples matched their expected outcomes. The 40 request fixtures agreed with runtime validation. Single, multiple and failed managed replies matched the result schema. |
| Bundled MCP server over stdio | In the managed profile, nine relevant entry points were visible, the filtered catalog returned eight current or deprecated IDs and a context-free GPT request failed before dispatch. |
