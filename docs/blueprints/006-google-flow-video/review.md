# Independent review of Google Flow video generation

16 December 2026 · [Design](blueprint.md) · [Evidence from the editor](../../research/2026-12-16-google-flow/README.md)

## Method

Rounds 1 through 5 each started two new, separate read-only sessions. After round 5, each reviewer continued its own session to recheck the entire revised design and test its earlier findings for regressions. Claude Code 2.1.348 ran `claude-fable-5-2`. Codex CLI 0.178.0 ran `gpt-6.3-astra`. The controller checked the actual Claude result model and session ID and the Codex turn model and thread ID. Each reviewer received identical design bytes and a SHA-256 digest, an isolated snapshot of relevant source at `635403e4`, the desktop research and Ego Lite 2.2.1 guide. No channel media, scores, other review or target score went into the prompt. Continuations retained only that reviewer’s own session history. The review log is outside the design digest.

Both reviewers had to reach 95 on the same file and report no unresolved blocker. Scores are independent judgments of a design. They give no estimate of generation quality or service availability. Each reviewer was asked for concrete failure traces, one deduction per root cause and the smallest remedy. The rubric stayed fixed.

| Key | Scope | Maximum |
|---|---|---:|
| A | Scope, feasibility and policy | 15 |
| B | Channel and reference identity, transfer, revisions and sync | 15 |
| C | Shot compilation, timing, voice and prompt fidelity | 20 |
| D | Browser behavior, observation, import and evidence | 15 |
| E | Approvals, cost, concurrency and crash safety | 20 |
| F | Integration, selection, rollout, testability and rollback | 15 |

## Scores

| Round | Reviewer | A | B | C | D | E | F | Total | Verdict |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| 1 | Fable 5.2 | 13 | 12 | 15 | 13 | 11 | 11 | **75** | Three blockers for the paid pilot |
| 1 | Astra 6.3 | 15 | 13 | 16 | 12 | 15 | 9 | **80** | Two blockers for remote execution |
| 2 | Fable 5.2 | 13 | 13 | 15 | 11 | 13 | 8 | **73** | No global blocker. Three prerequisites for project pairing |
| 2 | Astra 6.3 | 15 | 13 | 18 | 14 | 13 | 10 | **83** | Three blockers for paid execution |
| 3 | Fable 5.2 | 13 | 11 | 14 | 11 | 13 | 8 | **70** | One blocker for live editor qualification |
| 3 | Astra 6.3 | 13 | 13 | 16 | 14 | 16 | 12 | **84** | Blocked paid execution on checkpoint continuity |
| 4 | Fable 5.2 | 11 | 10 | 18 | 11 | 17 | 8 | **75** | Blocker at the installation boundary |
| 4 | Astra 6.3 | 13 | 12 | 16 | 14 | 16 | 15 | **86** | Blocked the upload and click paths |
| 5 | Fable 5.2 | 11 | 10 | 18 | 10 | 17 | 13 | **79** | No blocker. Pilot feasibility and contract gaps |
| 5 | Astra 6.3 | 15 | 13 | 15 | 11 | 14 | 12 | **80** | Blocked on disclosure, account rollback and undeclared speech |
| 6 | Fable 5.2 | 13 | 13 | 17 | 13 | 18 | 13 | **87** | No blocker. Feasibility gaps remained |
| 6 | Astra 6.3 | 15 | 15 | 18 | 10 | 19 | 13 | **90** | Blocked restricted trial attribution |
| 7 | Fable 5.2 | 12 | 15 | 19 | 13 | 19 | 14 | **92** | No blocker. Paid pilot feasibility risk |
| 7 | Astra 6.3 | 15 | 15 | 20 | 12 | 16 | 13 | **91** | Blocked on source races and circular entry |
| 8 | Fable 5.2 | 13 | 14 | 20 | 14 | 18 | 14 | **93** | No blocker. Conditional feasibility remained |
| 8 | Astra 6.3 | 15 | 13 | 18 | 15 | 18 | 13 | **92** | Blocked dispatch recovery |
| 9 | Fable 5.2 | 14 | 15 | 20 | 15 | 19 | 15 | **98** | No blocker. Account evidence remains unverified |
| 9 | Astra 6.3 | 14 | 15 | 20 | 15 | 18 | 13 | **95** | Pilot conditional. Holds for migration and edited delivery |
| 10 | Fable 5.2 | 14 | 15 | 20 | 15 | 19 | 15 | **98** | No design blocker |
| 10 | Astra 6.3 | 15 | 14 | 20 | 15 | 20 | 14 | **98** | No design blocker |

## Revisions after round 1

Fable identified a risk of spending before a click, indefinite interference with gateway jobs and unsafe older readers. Astra found that a prior approval could be replayed and that a delayed download could be attached to another request. Both permitted local design work to proceed. The second design addressed all 21 deductions.

| Finding | Design change | Sections |
|---|---|---|
| Fable 1 | Bounded, owner-confirmed loss disposition with an immutable no-replay record and account freeze. Unknown remote outcomes stay labeled unknown. | 7 |
| Fable 2 | Capture activity before composition, hold bounded exposure, use literal insertion and freeze unexpected dispatches. | 6–7 |
| Fable 3–4 | Keep gateway-only admissions independent of the Flow journal. Expire a fenced draft only after proving worker quiescence and no side effects. | 7 |
| Fable 5 | Define candidate clip grids, handle reporting and the measured output envelope. Refuse silent padding or retiming. | 5, 8 |
| Fable 6 | Keep the route variant separate, map slots to actual controls and preserve the saved direction. | 5 |
| Fable 7–8 | Define wardrobe views and a separately authorized body sheet. Attest the account from Flow's own menu. | 4 |
| Fable 9–10 | Migrate enrolled stores under a version fence, exclude old readers and require unchanged legacy hashes and approvals. | 7, 9 |
| Fable 11–13 | Specify bootstrap data and authenticated worker transport, pre-transfer mark checks and independently signed policy. | 1–4 |
| Astra 1 | Require user presence and a signed, single-use challenge for the displayed digest and decision kind. | 3 |
| Astra 2 | Isolate the download page, prove event-to-result linkage, reject competing or late events and qualify the link before the pilot. | 8–9 |
| Astra 3 | Generate the V2 state block and validate order, pose, camera and ending at each representation. | 5 |
| Astra 4 | Keep the native track for effects as well as speech. Listen to the assembled shot. | 8–9 |
| Astra 5 | Check all Character slots and wardrobe on reuse, including an unchanged portrait. | 4 |
| Astra 6–8 | Add priority stop, revision checks for replacement and clear, and an exact baseline for revising any take. | 3, 8 |

## Revisions after round 2

The independent scores diverged. Neither met the threshold. The third revision reconciled the following problems.

| Finding | Change | Sections |
|---|---|---|
| Fable 1 | Apply the global mark ban before channel policy. Preserve honest unreviewed status. Keep quality checks for qualification or a requested review. | 1, 8 |
| Fable 2–3 | One neutral alias per content item, distinct local roles, a headless look sidecar and named panel consumers. | 4 |
| Fable 4–6 and Astra 5–6 | Define shortest-clip behavior, retain the face-first rule for named inserts, reject those in Frames, specify embedded coverage, catalog limits and a bounded prompt read/write contract. | 3–5 |
| Fable 7–9 and Astra 7 | Add a second full-file proof for opaque downloads, task ownership checks, safe picker entry and a focus check for every insertion. | 6, 8 |
| Fable 10, 12–13 and Astra 1 | Probe live limits before edits, check aggregate preparation risk, preserve the hold until positive clearance, separate transfer and draft expiry, and account for out-of-band activity. | 3, 6–7 |
| Fable 11 | Require authoritative finality and a signed negative decision before releasing a consumed request at zero. An unchanged gallery and balance can lag. | 7 |
| Fable 14–15 and 17 | Place the journal in the signed helper, define lock ownership, package and qualify the controller and preserve verification across key rotation. | 3, 7–9 |
| Fable 16 and Astra 2–3 | Reconcile every generation of production copy. Retain the current ledger and disable admission on rollback. Prohibit writable restoration of an obsolete economic history. | 7, 9 |
| Astra 4 | Allocate the output identifier before hashing the plan to remove a circular path dependency. | 7–8 |

## Revisions after round 3

Both reviewers identified new risks. The fourth design separates deployment on a dedicated clean root from later migration of historical work. It requires observable service evidence before authorizing live composition. An empty balance or successful trial alone cannot establish that evidence.

| Finding | Change | Sections |
|---|---|---|
| Fable 1, 10 | Check basic viability before building the helper. Define a supervised no-generation probe, the external evidence alternative and the production clearance contract before testing the picker. | 1, 7, 9 |
| Fable 2–3 and Astra 5 | Require per-item rights in the signed transfer, distinct pairing and coverage decisions, and immutable revisions or original verification for mutable named files. | 3–4 |
| Fable 4 and Astra 3 | Separate empty clocks from incomplete actions and dependent boundaries. Use the grid and a disclosed handle for eligible off-grid requests. Retain full originals. | 5, 8 |
| Fable 5–6 and Astra 6 | Persist explicit opening intent, use positional references after chips and include the actual bound camera line in the fixture. | 3, 5 |
| Fable 7 and Astra 4, 7 | Separate visible-mark clearance from optional quality reviews. Prove both result and rendition identity. | 8 |
| Fable 8–9 | Require complete result enumeration and handle update notices and task ownership without persistent browser target IDs. | 6 |
| Fable 11–12 | Time the decision from the quote, give preparation its own bound, verify controls before permit consumption and handle a proved no-click exit. | 7 |
| Fable 13–14 and Astra 1 | Start with fresh isolated roots. Check the independent high-water record at every enrolled admission. Clear superseded generic pins and defer legacy migration until reader exclusion is demonstrated. | 7–9 |
| Fable 15–16 | Split pure transition tests from macOS conformance. Keep account limits outside the static catalog. | 5, 10 |
| Astra 2 | Resolve current pins into an in-memory build view and matching segment rows. Use the same source in verification and native audio extraction without rewriting cards. | 8 |

## Revisions after round 4

Both reviews accepted the bound camera fixture. The fifth design separates the registration checks for existing and enrolled workspaces and adds explicit verification at both external action boundaries.

| Finding | Change | Sections |
|---|---|---|
| Fable 1–2, 13 | Add a narrowly authorized synthetic upload test and a dedicated-account demonstration before enrollment. The restricted trial reserves the sum of preparation and execution risk. Without evidence of an upper bound on late activity, that trial cannot qualify. | 1, 3, 7, 9 |
| Fable 3–5 | Rotate projects before enumeration becomes unsafe. Create a new suffixed upload only with fresh approval. Check Character visibility and default to named images. | 4, 9 |
| Fable 6–7 | Refuse face slots in Frames, resolve the live duration set consistently and keep account data out of the catalog. | 5 |
| Fable 8–11 and Astra 6 | Define client and controller ownership, IPC feasibility, update handling and residual draft cleanup. A lost draft invalidates the quote and plan. | 3, 6, 9 |
| Fable 12, 14–15 | Distinguish protected enrollment from the Flow journal. Keep never-enrolled installs independent. Test the v2 summary reader in Stage A. Close alternate prompt and action paths. | 3, 7, 10 |
| Astra 1–2 | Check clocks, live identity and single-action dispatch at the final boundary. Prove a chooser belongs to the approved input before exposing any file. | 4, 7 |
| Astra 3–5 | Account for outgoing moving carries, check score directions in every text representation and bind preset decisions to the exact character, audition and policy. | 3, 5 |

## Revisions after round 5

Fable distinguished a safe refusal from an operable pilot. Astra identified disclosure, rollback and undeclared-audio failures. The sixth revision makes the controlled operation a blocking call and distinguishes the qualified trial from the general production profile.

| Finding | Change | Sections |
|---|---|---|
| Fable 1–2, 11 | Remove early synthetic uploads. Provide a bounded single-account trial that reserves the entire dedicated pool and separates permission to invoke from evidence to release. | 1, 7, 9 |
| Fable 3–5 and Astra 7 | Keep explicit policy authority for any first-frame-only exception. Stage with the approved basename. Use one preparation and composition operation for transient inputs. | 3–5 |
| Fable 6–7 and Astra 3 | Pass effective capacity explicitly, qualify a canonical text representation and reject any vocal direction outside a closed grammar. | 4–5 |
| Fable 8–10, 12 and Astra 1 | Use a server-owned blocking operation, passive account binding, final non-retargeting guards, explicit runtime qualification and enrolled-host isolation. | 3, 6–7 |
| Fable 13 and Astra 2 | Seal retired roots, protect the independent account checkpoint and coordinate it with each production root. | 7, 9 |
| Astra 4–6 | Require live revision-checked playback, simulate the real assembly clock and separate recovery observation and download authority. | 3, 5, 8 |

## Revisions after round 6

Astra verified the seven previous corrections and identified an attribution ambiguity. Fable verified the blocking controller and questioned whether the pilot could use real inputs. The seventh design separates a trial's spending bound from proof that a particular click created a particular take.

| Finding | Change | Sections |
|---|---|---|
| Fable 1, 8 and Astra 1, 5 | Define the trial risk decision, settlement evidence, refill rules, retirement and isolation. Require causality for a selectable take. Quarantine an exposure-only trial even with a matching debit. | 1, 3, 7–9 |
| Fable 2, 4 and Astra 4 | Qualify sandbox isolation early on both hosts. Name guarded node-bound input candidates. Put all browser phases under a single controller boundary. | 6–7, 9 |
| Fable 3, 5–6 | Preserve visual prose within normal editing rules. Constrain the audio channel, specify depicted identity handling and exercise transient detachment only in fixtures. | 4–6, 9 |
| Fable 7 and Astra 2 | Require a live viewer session and allow separate historical evidence IDs without production authority. | 3, 8 |
| Astra 3 | Size original V1 action events before projection. The shared event clock returns six seconds for two consecutive three-second actions. | 5 |

## Revisions after round 7

Both sessions confirmed the previous corrections. They differed on what a single result and a matching debit establish. The design retains the stronger causal requirement. An accidental billable draft followed by a failed approved click can leave a single matching result. Where attribution is unavailable, report that limitation before funding any trial.

| Finding | Change | Sections |
|---|---|---|
| Fable 1 and Astra 4 | Separate a financially settled quarantined experiment from an authorized production take. Retain the service feasibility gate in A1. | 7, 9 |
| Fable 2 and Astra 2 | Split controller input by purpose, permit first-time setup without a prior plan and use a single-use helper launch. | 3, 6 |
| Fable 3–4 | Launch the controller independently from the sandboxed adapter. Keep the pilot operator session separate from publishing workflows. | 2, 7 |
| Fable 5 and Astra 5 | Preserve silent expression cues. Stop on a canceled input event, including one that retained focus. | 5–6 |
| Astra 1 | Serialize editorial commits and permit consumption, including cross-episode dependencies. | 7 |
| Astra 3 | Serve an integrity-verified client and data-only projections on the authenticated review origin. | 8 |

## Revisions after round 8

The reviewers identified different hazards in editorial locking. The ninth design freezes the submitted revision and its active pointer only. A producer can keep editing a separate revision and the shared sheets. Browser-side closure and financial reconciliation require independent evidence.

| Finding | Change | Sections |
|---|---|---|
| Fable 1 | Make invocation-specific acknowledgment and pre-click finality explicit feasibility checks. Keep the stricter attribution requirement because draft exposure alone cannot authorize generation. | 7, 9 |
| Fable 2 and Astra 1 | Snapshot external inputs, compare at consumption, serialize activation and retain the narrow barrier until browser effects are closed. Worker termination alone is insufficient. | 7 |
| Fable 3–4 and Astra 2–3 | Keep client MCP connections intact, redeem through the broker, include pairing in the run, add qualification without a paid permit and recover interrupted transfers under item-specific observation authority. | 3, 6, 9 |
| Fable 5 | Use a signed mode of the shared layout with the matching previz and video side by side, retaining the data-only security boundary. | 8 |
| Astra 4 | Reject every multi-card unit, including legacy whole scenes. Individual units retain their identity and timing. | 5 |

## Revisions after round 9

The ninth revision reached the numerical target for both reviewers. Astra still held migration and edited delivery. The next revision retains the strict attribution decision and addresses the remaining accounting, interval and activation issues.

| Finding | Change | Sections |
|---|---|---|
| Fable 1 | Retain the A1 service evidence gate. No existing evidence authorizes a selectable Flow take today. | 1, 7, 9 |
| Fable 2 | Bind transfer and spend to a unit-level dependency digest. Changes to unrelated shots and verified post-capture intervals do not stale that digest. | 7 |
| Astra 1 | Count each consumed job with a separate child identity across copies. The container does not count. Add a three-plus-two attempt regression case. | 7, 10 |
| Astra 2 | Add an explicit signed interval mutation with concurrent selection checks and project both edit boundaries alongside the clip. | 3, 8 |
| Astra 3 | Separate prior demonstrations from a limited qualification tooling path that returns to the same evidence gate before production enrollment. | 9 |

## Final assessment and limits

**Revision 10 reached 98/100 from each reviewer.** Both found no design blocker. The file is frozen at the reviewed hash. These four one-point deductions are still open. They belong in the implementation backlog. They do not change the evidence required to authorize a live operation.

| Reviewer | Remaining issue | Consequence and recommended check |
|---|---|---|
| Fable | The observed editor has not proved invocation-specific attribution or authoritative pre-click finality. | Test those properties in A1. Keep uncertain outputs quarantined. A single matching debit and result cannot distinguish an accidental earlier submission. |
| Fable | A changed neighboring join can invalidate an otherwise usable source take. | Separate the original sizing decision from delivery validity. Check whether an existing handle covers the revised transition. |
| Astra | Embedded coverage may still be compared with a board-wide revision. | Use the global revision for concurrent writes only. Test that an unrelated scene's music preserves coverage while changing the referenced prop invalidates it. |
| Astra | Two trims can share the original media hash and mark-clearance fields. | Key edit clearance separately by interval digest and invalidate it on replacement. Check it again before build. |

Review convergence gives confidence in the design under its conditions. It does not establish that a particular Google account exposes the required controls, that a voice sample can become a Flow voice, or that the existing gateway-only rule has changed.

## Local verification

- An isolated build of the baseline passed 1,851 server tests. Skill lint passed 17 rules across 39 skills. These check the existing plugin.
- The V2 example matches `orderedStates` with the opening bound to Start and the camera annotation added by `bindDraftCamera`. Rebinding is idempotent and a local serialization round trip preserves the line break. It passes `checkOrderedStates` and `checkContinuousPrompt`. Removing the middle action, repeating the state block and losing the opening binding each caused the expected rejection.
- With the proposed 24 fps grid, the existing `takeSeconds` helper returns 4 seconds for a 4-second shot, 3 for a 1.25-second shot and 3 for an unstated shot after `callSeconds`. Only the first qualifies for the pilot. Two V2 shots yield two units. An unpartitioned legacy scene yields the whole-scene sentinel.
- The shared music check rejected a request for an orchestral score and accepted the unscored fixture. The actual frame clock yielded 96 frames at 24 fps and 121 at 30 fps for a 3.75-second body plus a 0.25-second carry. The four-second source fails the second coverage check.
- The installed-version transaction in the source snapshot rejected a synthetic version 2 state before its mutation callback and left the bytes unchanged. Read-only legacy projections and mixed installs still need the specified rollout tests.
- No Flow uploads, paid clicks, provider calls for a new video or actual media verification were part of this design review. Release remains conditional on the policy, editor and operational tests in the blueprint.

## Session and file evidence

The digest covers the entire UTF-8 `blueprint.md` including the final newline. Each independent review used the same bytes in its prompt and private source copy.

### Round 1

- Design `e570aba930c13511c891b7559e090114b33f6e423aa5de4cc96fa6c238048ed8`
- Claude Code `feb5b194-9f1a-48f5-a199-f874063d4ebc`
- Codex `01a27d8e-b45c-7200-bd84-f1b0a7517360`

### Round 2

- Design `19247d1331c6a68992d53418692964eddd1c6529e0a3c4a6d8692d164d6f6f76`
- Claude Code `bf836b82-08cb-4f09-b183-9eb3142f8a3b`
- Codex `01a27d98-3920-7010-8380-e6c352ed9060`

### Round 3

- Design `7ade968bb3c7a1c10104490b54f80dfd7d70e23309e457db1374fe534557d569`
- Claude Code `15d9de8d-8f9f-4364-8fad-316f00ea69bc`
- Codex `01a27da1-c562-7152-894e-f7ce75b08cc6`

### Round 4

- Design `d5121468c887c9c425bc37d180d0891f17c69312fdd0c26c9f3b9c4e5c1a435e`
- Claude Code `7a545946-1eae-4077-8a1a-89e8c2efa390`
- Codex `01a27dad-20c6-7342-9136-a5b2a7cc9e80`

### Round 5

- Design `cc285ed8e2c7e28df2f15e2144b0b7094dd22b642e9852935b0ed45be2340c82`
- Claude Code `48ba8f09-04f0-4822-b64d-0b272956ef3e`
- Codex `01a27dbd-2ac8-71e3-a7b5-9b0a5ede77fb`

### Round 6

- Design `e2f9c52bd4d286f7ae4bafa615edaf6a90ca2fbef664a46fdefca559be28ef82`
- Claude Code `48ba8f09-04f0-4822-b64d-0b272956ef3e`
- Codex `01a27dbd-2ac8-71e3-a7b5-9b0a5ede77fb`

### Round 7

- Design `458c928081e1241e4b128a35816f37523d201965e431cb2d33973b1eb2f5612b`
- Claude Code `48ba8f09-04f0-4822-b64d-0b272956ef3e`
- Codex `01a27dbd-2ac8-71e3-a7b5-9b0a5ede77fb`

### Round 8

- Design `598ce27357016a70d938aabaa7fb26a564d8933035c9b2a417b03f49a2480781`
- Claude Code `48ba8f09-04f0-4822-b64d-0b272956ef3e`
- Codex `01a27dbd-2ac8-71e3-a7b5-9b0a5ede77fb`

### Round 9

- Design `c6faabf7316df6dc31741092f82de7b7d1eabd2fa5329f25778b6e56c74158a6`
- Claude Code `48ba8f09-04f0-4822-b64d-0b272956ef3e`
- Codex `01a27dbd-2ac8-71e3-a7b5-9b0a5ede77fb`

### Round 10

- Design `28f8fb1f51ec05c781cc1d09f0b84a39786afc7837800a810e3c3208115dcd62`
- Claude Code `48ba8f09-04f0-4822-b64d-0b272956ef3e`
- Codex `01a27dbd-2ac8-71e3-a7b5-9b0a5ede77fb`
