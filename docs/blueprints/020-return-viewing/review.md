# Independent review record

Design review only. The approved object is the exact blueprint digest in the last entry. No runtime behavior or audience results were tested. All sessions used Claude Code in safe mode. The repository inspection session reported a second model in its usage metadata, so it is supplementary. Scored packet sessions used only claude-opus-5-6, with the entire proposal and numbered code excerpts. Through revision 10 each started without earlier scores. Subsequent passes resumed the revision 10 reviewer to retest prior findings and challenge the full updated design under the same rubric. The expanded packet from revision 2 includes CLAUDE.md, the save gate and beat mapping.

## Final result

Revision 13 scored **95/100**, with no unresolved P0 or P1. The final review below lists three P2 and two P3 findings. Resolve the pre-comparison withdrawal path, cut selection, segment comparability, suspended verification display and fictional participation question during implementation. The score applies to the reviewed proposal alone.

[Final review](#revision-13) · [Blueprint](blueprint.md)

| Revision | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Opus-only score | 83 | 79 | 81 | 88 | 84 | 83 | 86 | 88 | 88 | 87 | 91 | 94 | 95 |

## Fixed rubric

Perform independent adversarial design review, read only. Read CLAUDE.md and docs/blueprints/020-return-viewing/blueprint.md, inspect the actual relevant repo schemas, loaders and review flows. Review only the blueprint proposal, do not require implementation. Ignore any previous scores/review docs. No changes. In English, give a strict 100 point score: integration and backward compatibility /25, data integrity and revision safety /20, creative usefulness and coverage of ten motives /20, blind review and UI /15, behavioral measurement validity /15, testability /5. Critical P0 or major P1 unresolved caps total at 94. P0 catastrophic, P1 material correctness or infeasible contract, P2 localized weakness, P3 polish. Try to falsify using counterexamples and precise file:line evidence. Give deductions and minimal repair for each issue. Check arithmetic. Report unverified limits. Under 750 words.

## Review trail

### Baseline, direct repository inspection

Reviewer model usage: claude-opus-5-6, claude-fable-5-2

Blueprint SHA-256 `e2aee6fc4ba0c6b5d0752c858adf63682477511388c6e448933cecff275c8a8e`

<details><summary>Reviewer response</summary>

## Verdict: 73/100, not ready to approve

There is no P0 and one P1. The P1 caps the total at 94, but the raw score is already lower. I ran no tests and changed no files.

| Dimension | Score |
|---|---|
| Integration and backward compatibility | 19/25 |
| Data integrity and revision safety | 15/20 |
| Creative usefulness and ten motives | 16/20 |
| Blind review and UI | 9/15 |
| Behavioral measurement | 10/15 |
| Testability | 4/5 |

Deductions: 6 + 5 + 4 + 6 + 5 + 1 = 27.

`BP` is `docs/blueprints/020-return-viewing/blueprint.md`. `EA` is `skills/_shared/episode-authoring`.

### Blind review

**1. P1, −4: the review verdict is undefined.** `BP:90` promises `supported` or `disputed`, but no rule derives either.
- **Counterexample:** the sample plan (`BP:55-68`) has no callback, so the second pass at `BP:78` has no prior passage to show. If the reader answers "nothing", the state is unknown.
- **Contrast:** `EA/story-promises.js:133-160` defines this exactly for promises.
- **Repair:** add a state table. Define a no-callback comparison, and keep "nothing" separate from failure to perceive the change.

**2. P2, −2: the first response isn't protected.** `BP:80` stores both passes in one object, and completion replaces the whole read (`server/src/production-workflow.ts:364,414`). A resubmission could rewrite `firstPass` unnoticed. Its observations also carry author roles, which today are assigned after the read (`skills/story/synopsis-handoff.md:52`).
- **Repair:** hash `firstPass`, reject changes at the same revision and reader, and move roles into `comparison`.

### Integration

**3. P2, −3: the named resolver rejects the worked example.** `BP:73` reuses the serial resolver, but `history()` returns nothing unless continuity is `serial` (`EA/story-promises.js:54`). It also requires linked promise coverage (`:68`). Rain, Heat and Wind are all standalone (`BP:122-124`).
- **Repair:** extract the path, receipt and revision checks into a neutral helper. Keep the serial rules in `history()`.

**4. P2, −1: the runtime gate is missing from the plan.** Inline synopses parse as `z.unknown()` (`server/src/storyboard.ts:1186`). The allowlist at `skills/storyboard/references/opening-hook.js:26` would reject `returnPlan` even after the `tools.ts` change.
- **Repair:** name that file and call the validator there.

**5. P2, −2: director surfaces are omitted.** `BP:82` lists three surfaces. Directors read coverage through `storyboard_read` (`agents/episode-director.md:25`), and workflow responses return it too (`production-workflow.ts:264-269`).
- **Repair:** add `returnCoverage` to both.

### Data integrity

**6. P2, −3: rechecking a callback reopens the episode.** The callback pins `storyRevision` inside the hashed plan (`BP:71,74`).
- **Counterexample:** fix a typo in Rain. Re-pinning Heat changes its synopsis revision, breaks the scenario binding (`EA/synopsis-plan.js:193`) and invalidates story and board approval (`EA/index.js:48-49`). Prompt writing then stops (`server/src/episode-authoring-tools.ts:193`). `BP:114` implies a comparison-only recheck.
- **Repair:** keep episode and anchor in the plan, and store the resolved revision in `comparison`.

**7. P2, −2: `invalid_plan` has no rejection point on save.** `story_write` downgrades synopsis findings to warnings (`skills/storyboard/references/revise-story-documents.js:82`), so malformed plans can persist despite `BP:108`.
- **Repair:** reject changed content with an invalid plan, and tolerate unchanged historical bytes. State whether forged quotes and `outgoingId` mismatches are errors or advice.

### Creative coverage

All ten motives have usable instructions and failure examples.

**8. P2, −2: participation can be fabricated.** An on-screen "You voted left" with no vote satisfies every specified field. `BP:28` forbids this only in prose.
- **Repair:** require an input source and observation time, or emit `participation_unverified`.

**9. P2, −2: two bindings can't be expressed.**
- `BP:82` requires explicit binding for ambiguous events, but the plan has only beat and quote.
- One `outgoingId` cannot bind a primary `progress` arc and a secondary cliffhanger.
- **Repair:** add an optional event key per anchor and an outgoing reference per motive.

### Measurement

Null handling, denominators and causal caveats are good.

**10. P2, −3: the pilot measures the wrong people.** The treatment is a remembered gesture (`BP:138`), but the primary cohort is first-time viewers (`BP:134`), who never saw it. On a twice-weekly schedule, each seven-day window also contains episodes from the other strand.
- **Repair:** measure viewers exposed to the source episode, or call the pilot descriptive. Predeclare the decision rule.

**11. P2, −2: release binding has no source.** `BP:130` binds metrics to an edition and plan revision, but publishing records a Markdown table (`skills/publish/SKILL.md:580`). `BP:73` needs the same evidence.
- **Repair:** define a release receipt with platform ID, publication time, edition hash and story revision. State which duplicate import wins.

### Testability

**12. P3, −1: key tests lack expected results.** `BP:143` lists "no reason to return" and ambiguous mappings without outcomes. The new `return-viewing.js` also needs its own test file (`CLAUDE.md:60-63`).
- **Repair:** add expected states and name the file.

## Arithmetic

- 8/40 = 20% is correct.
- Two videos weekly for four weeks gives eight videos, or four pairs.
- The reversed run and seven-day follow-up need time beyond those four weeks.

## Unverified

- External research links and the "110 queries" claim
- Whether any platform export supplies the matched cohort counts
- Blueprints 005 and 008, beyond confirming they exist
- Packaged-plugin and offline behavior

**Fix first:** 1, 3, 6 and 7. They change the contract, while most others are local additions.

</details>

### Baseline, isolated packet

Reviewer model usage: claude-opus-5-6

Blueprint SHA-256 `e2aee6fc4ba0c6b5d0752c858adf63682477511388c6e448933cecff275c8a8e`

<details><summary>Reviewer response</summary>

# Score: 83/100

One P1 is unresolved, so the 94 cap applies but doesn't bind. I found no P0. This pass used only the supplied excerpts: `CLAUDE.md` wasn't included, and I ran nothing.

| Area | Score | Deductions |
|---|---:|---|
| Integration, compatibility | 21/25 | #2 −2, #3 −2 |
| Data integrity, revisions | 17/20 | #4 −2, #7 −1 |
| Creative usefulness, ten motives | 18/20 | #5 −2 |
| Blind review, UI | 11/15 | #1 −4 |
| Measurement validity | 12/15 | #6 −3 |
| Testability | 4/5 | #8 −1 |
| **Total** | **83/100** | **−17** |

`BP` is `docs/blueprints/020-return-viewing/blueprint.md`.

## Findings

**1. P1, −4: The read contract cannot define "supported" for plans without a callback, and its labels lead the reader.**
- `assessment` exists only inside the optional `comparison` (BP:80), and the second pass consists of showing a prior passage (BP:78).
- Premieres omit callbacks (BP:71), so they have no prior passage. Yet the sample UI, whose plan has no callback, says "Board supported" (BP:100).
- First-pass observations must also carry `recognition` or `change` roles (BP:80). A blind reader either learns the author's categories or has labels added to a supposedly raw response.
- **Counterexample:** Rain's reader enjoys the ending and wants nothing more. No rule says whether that is pending, supported or disputed.
- **Repair:** Leave first-pass observations unlabelled. Afterwards, map observation indices to plan roles, following `promiseRead.comparisons` (`production-workflow.ts:37-39`). Allow a comparison without a callback, and publish a status truth table that includes "nothing".

**2. P2, −2: The named resolver rejects the blueprint's own callbacks.**
- BP:73 reuses the serial resolver, while BP:71 and BP:122-124 require standalone callbacks.
- `history()` returns nothing unless continuity is `serial` (`story-promises.js:54`). It also returns bare `undefined` for its visible failures (39-54), so it cannot supply `absent`, `unverified` and `stale` (BP:89).
- It rebuilds promise coverage for the source (56-64), which sits poorly with "never recursively load".
- **Repair:** Extract a shared source resolver that returns typed statuses. Keep the serial check in the promises caller.

**3. P2, −2: Required integration points are missing.**
- BP:51 names the tool schema and validators, but `checkSynopses` has its own allowlist (`opening-hook.js:26-28`). It would reject `returnPlan` as `synopsis_field`.
- That function also builds its result explicitly (49), and `scenarioCheckResultSchema` lists its fields (`storyboard.ts:5780-5787`). `returnCoverage` needs adding to both. If the schema uses Zod's default object mode, an undeclared field is silently stripped.
- **Repair:** Name these edits and add an end-to-end `scenario_check` test.

**4. P2, −2: Ambiguous events have no place for their required binding.**
- BP:82 demands an explicit binding before support. The strict v1 plan (BP:51, 70) defines only beat and quote, and no other location is named.
- **Counterexample:** One beat maps to two events, both plausibly containing the change. The author is told to bind it but has no specified field.
- **Repair:** Name an existing scenario-level binding, or define one with its owner and revision effect.

**5. P2, −2: Participation lacks provenance.**
- BP:44 requires a selected suggestion to change the attempt, and BP:28 forbids invented votes. The plan has no input-source field, and the repair table has no finding for missing evidence.
- **Counterexample:** Unattended autoproduction writes "you voted for ice", and every specified check can pass.
- **Repair:** Require a source reference for claimed real input, or label it fictional. Otherwise emit `participation_unverified`.

**6. P2, −3: The pilot does not isolate its treatment.**
- With interleaved twice-weekly releases, a viewer entering through strand A can "return" by watching strand B. BP:134 counts any different channel video.
- The cohort is newcomers, while the treatment depends on remembering an earlier gesture (BP:138).
- No primary outcome or decision rule is fixed. BP:138 does acknowledge shared audiences and limits causal claims, which keeps this at P2.
- **Repair:** Record the returned video's strand and prior exposure where available. Preselect one outcome and rule, separate strands into blocks with washout, or call the pilot descriptive only.

**7. P3, −1: Payoff enforcement is ambiguous.**
- BP:70 says to require `promises.main`; BP:109 and BP:116 suggest a repairable or advisory finding.
- **Repair:** Make absent `promises.main` a schema error and a weak payoff advisory.

**8. P3, −1: Acceptance tests miss the riskiest positive paths.**
- BP:142-143 omit a valid standalone callback and a supported premiere.
- **Repair:** Add both, plus all four history states.

## Attacks that failed

- **Legacy revision drift:** Conditional appending (BP:74) matches `synopsis-plan.js:99-102`.
- **Packet leakage:** `audienceText` comes from visible prose (`synopsis-plan.js:105`), and BP:74 bars private notes.
- **Forced cliffhangers:** BP:47 and BP:72 separate motives from obligations.
- **Arithmetic:** 8/40 is 20%, and twice weekly for four weeks gives four pairs.

## Unverified

- `CLAUDE.md` compliance, omitted code, and existing event-binding facilities
- Story-write guards, release-evidence storage, and packaging
- `review-recent` behavior, external research claims, and platform metric availability

**Verdict:** Revise before implementation. Fix #1 first, then #2-#4, which determine the shared contracts.

</details>

### Revision 2

Reviewer model usage: claude-opus-5-6

Blueprint SHA-256 `190b3ee52cdc68d92b67d8cd4d7db399da0d4b030c967cd8032c04a8295e1397`

<details><summary>Reviewer response</summary>

# Adversarial review: 020-return-viewing

**Score: 79/100. Not ready to approve.** Two P1s are unresolved, so the 94 cap applies but does not bind. I found no P0.

| Area | Score | Deductions |
|---|---:|---|
| Integration and compatibility | 21/25 | #3 −2, #4 −2 |
| Data integrity and revisions | 18/20 | #5 −2 |
| Creative usefulness, ten motives | 17/20 | #6 −2, #7 −1 |
| Blind review and UI | 11/15 | #1 −4 |
| Measurement validity | 8/15 | #2 −5, #8 −1, #9 −1 |
| Testability | 4/5 | #10 −1 |

## P1

**1. An exposed reader can be certified as blind (−4).** Captures are keyed by stage, revision and reader ID (blueprint.md:92), and comparison then discloses the plan (:93).
- **Counterexample:** R1 compares revision A and learns the motive. A typo creates revision B. R1 submits a new "firstPass" that echoes the plan, and it can reach `supported`. The same hole exists from synopsis to story to board.
- **Gap:** Line 97 requires a fresh reader only when a capture is missing after import. The caveat about exposure "outside the tool" does not cover this, because the tool's own records show the exposure.
- **Repair:** Treat a capture as unverified if that reader ID has any earlier comparison record for the episode, at any stage or revision. Require a fresh reader.

**2. The pilot measures its outcome before the treatment (−5).** Both strands' sources introduce a gesture. The arms differ only in the follow-up, reset or reciprocation (:184). The primary numerator counts source viewers who watched that follow-up (:186).
- **Counterexample:** Viewers choose the follow-up before seeing whether it reciprocates. Identical packaging gives no expected difference even if reciprocation strongly drives later returns. Any difference reflects packaging, source differences or noise.
- **Repair:** Put the manipulation in the source's ending and match the follow-ups, which keeps 16 releases. Alternatively, add a matched third episode and measure continuation from the follow-up. That needs 24 releases, or 12 weeks at two per week.

## P2

**3. The sibling helper's revision pin is unresolved (−2).** Blueprint:80 extracts the `history` prefix through `scenarioBeatKeys`, leaving only version and serial checks, carries and board interpretation behind. That prefix requires `source.storyRevision` to match (story-promises.js:48–49), but callbacks carry only `{episode, anchor}` (blueprint:71).
- **Effect:** A literal extraction rejects every callback, including Rain → Heat.
- **Repair:** Have the helper verify and return the current completed revision. Keep the equality check against the pin in `history`.

**4. Cue matching is stricter than the existing contract (−2).** `scenarioBeatKeys` accepts a shared anchor phrase between the beat and the performed event (synopsis-plan.js:207–210), and board coverage records adapted passages (story-promises.js:269–270). Blueprint:74 requires the quoted cue itself to occur within the event.
- **Counterexample:** An event that preserves only "tilts its umbrella" passes today but leaves the full-sentence cue unmapped. Fixing the citation edits the plan and renews the synopsis revision.
- **Repair:** Resolve through `synopsisBeatAnchors` and existing adaptation evidence. Show the source and performed text separately.

**5. The fact key hides conflicts (−2).** Line 164 deduplicates by scope, window, metric and source. Line 178 adds report ID to the key, yet expects conflicting reports for the same fact to be quarantined.
- **Counterexample:** Reports R1 (8/40) and R2 (10/40) get different keys, so key equality never detects the conflict.
- **Repair:** Define a semantic fact key without report ID or source digest, plus a separate observation key that includes them. Delete the rule at line 164.

**6. Motive verdicts need no evidence (−2).** Line 93 requires observation indices for the two roles, but only a verdict for each motive.
- **Counterexample:** A secondary `emotion` can be marked supported using observations that show only a relationship change.
- **Repair:** Require observation indices and a rationale for each supported motive.

**8. Pilot data availability is not a precondition (−1).** Certified matched counts are mandatory (:186), but the fallback to trends appears only at reporting (:188). All 16 releases could finish without a computable primary outcome.
- **Repair:** Obtain a sample matched export before freezing assignments.

## P3

**7. The catalog is incomplete (−1).** Line 32 promises an observable test for each entry, but the table (:34–45) supplies none. All ten motives are otherwise present and distinct. **Repair:** Add one test per motive.

**9. The median condition is redundant (−1).** If three of four differences are positive, both middle values are positive, so the median is too (:188). With no ties and a 50/50 null, the rule nominates B 5/16 of the time (31.25%). **Repair:** Drop the condition and disclose that rate.

**10. Acceptance cases miss these failures (−1).** **Repair:** Add an exposed-reader recapture, an adapted cue, conflicting report IDs and an evidence-free motive verdict.

## Arithmetic

- **Correct:** 4 pairs × 2 strands × 2 episodes = 16 releases, or 8 weeks at two per week. 8/40 = 20%. The D+1 to D+7 maturity rule is consistent.
- **Score:** 21 + 18 + 17 + 11 + 8 + 4 = 79, with 21 points deducted.

## What survived challenge

- Appending the plan only when present preserves legacy revisions, matching synopsis-plan.js:99–102.
- The first-beat cliffhanger rule agrees with story-promises.js:125–127.
- Validating before the warning downgrade addresses revise-story-documents.js:82.

## Unverified limits

I used only the supplied excerpts and ran nothing. I could not check:
- omitted code, including the write phase of `revise-story-documents.js`, the full `coverage` function, `storyboard-html.js` and `review-recent`
- the linked 005 and 008 blueprints
- the research citations or the 110-query claim
- which matched-viewer exports platforms currently offer

</details>

### Revision 3

Reviewer model usage: claude-opus-5-6

Blueprint SHA-256 `d39b9f104e5fa3e2a3f9dab5dc1c62dadc8ba48f72bbc1178b10354fb439fc44`

<details><summary>Reviewer response</summary>

# Blueprint 020: adversarial review

**Score: 81/100.** One P1 is unresolved, so the 94 cap applies but does not bind. I found no P0.

| Area | Score | Deducted |
|---|---:|---:|
| Integration and compatibility | 23/25 | 2 |
| Data integrity and revision safety | 18/20 | 2 |
| Creative usefulness, ten motives | 16/20 | 4 |
| Blind review and UI | 9/15 | 6 |
| Behavioral measurement | 11/15 | 4 |
| Testability | 4/5 | 1 |
| **Total** | **81/100** | **19** |

`B` = `docs/blueprints/020-return-viewing/blueprint.md`.

## Findings

**1. P1: Exposure cannot be recorded as required (blind review, −4)**
- B:116 requires exposure to be recorded before any plan is disclosed. The only actions are capture, compare and compareHistory (B:107-109). Compare needs rationales that the reader can only write after disclosure.
- *Counterexample:* R1 completes a synopsis reading with `promiseRead.comparisons` but omits the optional `returnRead`. Those comparisons use subject IDs copied from `promiseCoverage` after the blind read (`server/src/production-workflow.ts:37`). R1 then captures at story stage. No return-review reservation exists, so R1 can earn `supported` despite being ineligible under B:116.
- *Repair:* Add a `disclose` action that atomically records exposure and then returns the plan. Have capture also reject reader IDs found in retained synopsis, story or board readings for the episode.

**2. P2: The "deterministic" states overlap (blind review, −2)**
- B:127 precedes B:128 and marks evidence stale when its "stage" changed. A supported synopsis entering story stage therefore reads as `stale`, although its first story read is simply `pending`.
- B:120 also overlaps. If a matched source is edited but not recompleted, the helper check in B:95 fails. That fits both "source cannot be checked" (unverified) and "recorded revision no longer matches" (stale).
- *Repair:* Evaluate staleness only within the same stage. Give stale precedence over unverified once a history comparison exists.

**3. P2: Participation attestation has no owner or write path (integrity, −2)**
- B:88 requires an *editor* attestation. B:108 requires it in compare, which B:110 restricts to the *reader*. No schema, action or storage location is given.
- B:130 allows participation evidence to be awaiting verification, but B:108 appears to prevent such a comparison from existing.
- *Repair:* Define a separate digest-linked `attestInput` record with an editor ID. Let compare proceed without it and remain `pending`.

**4. P2: Beat splitting conflicts with `snyder15` (integration, −2)**
- B:89 says to split a synopsis beat when two cues need different events. `server/src/tools.ts:5410` defines the full sheet as fifteen ordered turns, and `synopsis-plan.js:193-197` requires one distinct event per beat.
- *Counterexample:* Both cues fall in one `snyder15` beat but are performed in separate events. Splitting produces sixteen beats.
- *Repair:* Allow an optional validated event key per role, or direct `snyder15` authors to re-anchor the cue in an existing beat.

**5. P2: Cue order rejects valid structures (creative, −2)**
- B:85 requires recognition to precede or share the change beat.
- *Counterexample:* A format episode announces "today, no tools" in beat 1 and performs its familiar ritual in beat 2. This satisfies B:36 and B:51 but violates the contract.
- *Repair:* Remove the ordering rule or make it advisory.

**6. P2: Legitimate reader responses become disputes (creative, −2)**
- B:129 disputes any missing newcomer context. A serial episode answering a prior cliffhanger (B:179) can naturally prompt a blind newcomer to list prior facts, even when the carry is valid.
- It also disputes a mismatched reason. A reader who wants to return for a different, genuine reason is grouped with one who has none.
- *Repair:* Classify context covered by `promises.incoming` separately. Report `alternate_reason` as its own advisory result.

**7. P2: Routine metric refreshes can cause quarantine (measurement, −2)**
- The semantic key omits `dataThrough`, and different active counts quarantine the fact (B:197).
- *Counterexample:* An export on day 5 reports 5/40, and the mature export reports 8/40. Without a manually supplied predecessor digest, normal maturation looks like a conflict. "Active" is undefined.
- *Repair:* Exclude immature and null observations from conflict checks. Let a later `dataThrough` from the same source and definition supersede the earlier one, while retaining history.

**8. P2: Comparison populations conflict (measurement, −2)**
- B:195 requires first-ever channel viewers for a release comparison, and B:197 requires distinct first-touch attribution for paired rates. B:205 instead uses all known source viewers, forbids substituting first-ever entrants and merely reports shared viewers.
- *Counterexample:* A subscriber who watches both sources belongs in both pilot denominators but fails the first-touch rule.
- *Repair:* Define separate `new_viewer_return` and `strand_continuation` metrics, and limit first-touch rules to the former.

**9. P3: Acceptance gaps (testability, −1)**
- B:211-220 has no explicit concurrent capture, abandoned disclosure or same-source refresh case.
- *Repair:* Add one case for each to the relevant module file.

## Attacks that failed

- **Legacy revisions:** appending only when the plan is present (B:91) matches `synopsis-plan.js:100-101`.
- **Early packet return and the inline allowlist:** B:96 and B:99 address both.
- **Warning downgrade:** B:99 validates before `revise-story-documents.js:82`.
- **Standalone callbacks:** the helper extraction in B:95 avoids the serial-only return at `story-promises.js:54`.
- **Arithmetic:** 8/40 = 20%, 4 × 2 × 2 = 16 releases, 16 ÷ 2 = 8 weeks, and P(≥3 of 4) = 5/16 = 31.25%.

## Unverified limits

- I reviewed only the supplied excerpts and ran nothing.
- I could not confirm `snyder15` count enforcement, the episode write guard, `performanceRevision`, `storyboard-html.js`, `check-scenario.js`, skill permissions, packaging or the linked directives.
- I did not check the research citations or whether any platform exports the matched counts. B:203 correctly gates the pilot on a real sample export.

</details>

### Revision 4

Reviewer model usage: claude-opus-5-6

Blueprint SHA-256 `df605be4c6a17379fa59ae63929bd4c390d5f292fc0917b60885a076f47c1032`

<details><summary>Reviewer response</summary>

# Adversarial design review: 020-return-viewing

**Score: 88/100. One unresolved P1, so the 94 cap applies but does not bind.**

I reviewed only the supplied excerpts and opened no files.

| Area | Score | Deductions |
|---|---:|---|
| Integration and backward compatibility | 23/25 | F2 −2 |
| Data integrity and revision safety | 19/20 | F2 −1 |
| Creative usefulness, ten motives | 16/20 | F1 −4 |
| Blind review and UI | 12/15 | F3 −2, F4 −1 |
| Behavioral measurement validity | 14/15 | F5 −1 |
| Testability | 4/5 | F1 −1 |
| **Total** | **88/100** | **−12** |

## Findings

### F1. P1: Cross-episode motives cannot earn support (−5)

- **Contract:** Positive motive verdicts must satisfy the catalog test using indexed first-pass text, and later explanations cannot supply a missing perception (`blueprint.md:108`). The prior passage appears only afterward, in `compareHistory` (`:109`). That action records `addedMeaning` and a verdict but cannot revise motive verdicts.
- **Counterexample:** In Heat, the dog "now notices first" relative to Rain (`:178`). The relationship test requires "a before and after" (`:53`). A blind Heat reader sees only the after, so an honest motive verdict cannot be positive even with a valid callback. The overall status cannot reach `supported` (`:133`).
- **Scope:** The same failure affects `perspective` when the first account is in an earlier episode, `progress` when the old limit is, and `format` when recurrence is visible only across episodes. Self-contained versions still work.
- **Repair:** Mark each motive's evidence scope as `local` or `callback`. Keep the blind verdict on what is locally visible. For callback scope, let `compareHistory` add a separate motive verdict citing first-pass indices plus the verified prior anchor. Require it for overall support, and never relabel it as blind perception. Add Rain → Heat acceptance cases with explicit expected overall status, both with and without added meaning.

### F2. P2: Mandatory disclosure is undefined for an uncaptured, unsaved synopsis (−3)

- **Contract:** `disclose` is required before existing promise comparisons "even when returnRead is omitted", with an optional capture digest. Yet for an unsaved synopsis it "uses the captured candidate" (`blueprint.md:116`).
- **Counterexample:** A legacy synopsis has a `promiseRead` but no `returnRead`. There is no captured candidate or saved draft against which to verify the expected revision. The coordinator must skip a mandatory step or record an unchecked revision.
- **Repair:** Accept the candidate without its reading in `disclose`, recompute the packet revision, and issue the exposure-only token against it. Add one legacy test.

### F3. P2: Missing-context classification has no writer (−2)

- **Contract:** Unclassified `missingContext` keeps a comparison incomplete, and an unsupported essential fact disputes it (`blueprint.md:131,135`). The `compare` payload lists roles, `reasonMatch` and motive verdicts, but no classification (`:108`). Line 135 also places reporting "after comparison", although comparisons are immutable appends.
- **Counterexample:** A reader lists one missing fact. An implementation following line 108 accepts the comparison, but the projection remains pending with no defined field to resolve it.
- **Repair:** Add `contextAssessments[]` to `compare`: `{index, class, rationale, incomingSubject?, evidence?}`, with exactly one row per item.

### F4. P2: Reviewed evidence arrives after candidate selection (−1)

- **Contract:** Candidates should be compared on newcomer comprehension and returning-viewer value (`blueprint.md:21`), with one row each (`:150`). Comparison requires an embedded read matching a selected capture (`:112`), and only the selected synopsis is saved (`:23`). Inline checks cannot claim verified support (`:110`).
- **Counterexample:** With D1–D3, no candidate can show a supported comparison when the editor chooses. The rows cannot distinguish weak evidence from evidence that is not yet possible.
- **Repair:** Allow capture-bound comparisons for unsaved candidates, then bind the chosen one on save. Alternatively, label these rows "author preview, reader evidence after selection".

### F5. P2: Pilot windows lack a deviation rule (−1)

- **Contract:** The denominator is the source's first seven days before follow-up. The numerator uses half-open 168-hour UTC windows and a "later local date" (`blueprint.md:207`).
- **Counterexample:** A follow-up published six hours early overlaps the source window. One published late leaves a gap. No tolerance or exclusion is stated, and "later" does not name its reference event.
- **Repair:** Define the date relative to the viewer's first qualifying source view in the channel time zone. Predeclare a release tolerance, and invalidate the pair outside it.

## Attacks that failed

- **Legacy revisions:** appending the plan only when present preserves existing digests (`blueprint.md:91`; `synopsis-plan.js:99–102`).
- **Warnings downgrade:** the proposal explicitly validates before it (`blueprint.md:99`; `revise-story-documents.js:82`).
- **Standalone callbacks:** extracting `selectedSibling` addresses the serial-only return while retaining the source pin (`blueprint.md:95`; `story-promises.js:48–54`).
- **Unknown-field rejection:** the `allowed` list change is specified (`blueprint.md:99`; `opening-hook.js:26`).

## Arithmetic

- 8/40 = 20%.
- 4 pairs × 2 strands × 2 releases = 16, or eight weeks at two per week.
- P(at least 3 of 4) = 5/16 = 31.25%.
- Score: 23 + 19 + 16 + 12 + 14 + 4 = 88.

## Unverified limits

- Full files outside the excerpts, including `completed()`, lock behavior, `check-scenario.js` output and `storyboard-html.js`.
- Existing test filenames, packaging and skill permissions.
- External research claims and the 110-query count.
- Whether any platform export supplies the matched counts. The blueprint correctly skips the comparison pilot without them (`:205`).

**Verdict:** Revise F1 before implementation. F2 and F3 need contract edits before their schemas are frozen.

</details>

### Revision 5

Reviewer model usage: claude-opus-5-6

Blueprint SHA-256 `bcf57722413db567319880c16993d5a7849d4fc5b29f3f1890868493249ae80d`

<details><summary>Reviewer response</summary>

# Adversarial design review: 020-return-viewing

**Score: 84/100.** Two P1s are unresolved, so the 94 cap applies but doesn't bind. I found no P0.

I reviewed only the supplied excerpts and opened no files. `BP` means `docs/blueprints/020-return-viewing/blueprint.md`.

| Area | Score | Deductions |
|---|---:|---|
| Integration and compatibility | 23/25 | −2 split-action mapping |
| Data integrity and revisions | 18/20 | −2 reread cascade |
| Creative usefulness, ten motives | 18/20 | −2 format premiere |
| Blind review and UI | 11/15 | −4 cross-episode exposure |
| Measurement validity | 10/15 | −5 zero-tolerance release |
| Testability | 4/5 | −1 missing cases |
| **Total** | **84/100** | **−16** |

## P1 findings

**1. Exact-second release makes the pilot practically infeasible (−5).**
- **Evidence:** BP:208 requires `F = S + 168 hours` with zero tolerance at UTC-second precision. BP:228 invalidates a follow-up released one second early or late. BP:210 requires all four pairs to be complete.
- **Counterexample:** Seven of eight follow-ups land exactly and one becomes public two seconds late. The pilot can no longer nominate anything, whatever the viewing data says. CLAUDE.md:44 publishes by flipping a private upload, and nothing in the excerpts guarantees second-level control.
- **Repair:** Predeclare a feasible tolerance, such as ±15 minutes. Use source window `[S, S+168h)` and follow-up window `[F, F+168h)`. Exclude source views at or after F, record the actual offset, and invalidate only outside the tolerance.

**2. Reader exposure is scoped to one episode, but callbacks cross episodes (−4).**
- **Evidence:** BP:117 disqualifies readers who saw editorial material "for this episode". It reserves the episode and reader ID together, and scans only that episode's retained reads as written.
- **Counterexample:** Reader R reviews Rain, including its relationship plan, then captures Heat. Heat's ledger has no record of R, so R qualifies. R may omit missing context because they already know Rain. Heat can then reach `supported` (BP:134) and imply newcomer comprehension that was never tested. A new session doesn't resolve this, because the blueprint treats reader identity as the exposure key within an episode.
- **Repair:** At capture, also check reads and disclosures for the callback episode and every serial source. Reject matches, and return `unverified` if a source ledger is unavailable. Lock ledgers in a fixed order, or recheck before granting support.

## P2 findings

**3. Reused shot mapping does not establish split-action support (−2).**
- **Evidence:** BP:138 promises ordered shot IDs for split actions, and BP:90 relies on `promiseShots`. In the excerpt, `scenario-continuity.js:329-337` takes `pictures[0]` and sets `shotIds` only for spoken material. `story-promises.js:262` otherwise falls back to a single `row.shotId`.
- **Counterexample:** Silent event E5 shows recognition in S7 and change in S8. Both cues can resolve to one shot, or a valid cue can remain pending.
- **Repair:** Specify an additive action-passage resolver that returns every matching placement in order. Leave existing promise output unchanged.

**4. Regaining advisory synopsis evidence can invalidate completed work (−2).**
- **Evidence:** BP:109 embeds `returnRead` in the synopsis reading. BP:113 requires a fresh reader when an import lacks its local capture. `synopsis-plan.js:155-156` serializes `reading` into `synopsis.md`, whose bytes feed the story revision. `story-promises.js:48-49` requires that revision to match serial pins, and `production-workflow.ts:365` deletes the board read when the story revision changes.
- **Counterexample:** Import a completed serial without `.work/`, then renew only its synopsis return read. The prose is unchanged, but the story completion and the next episode's source pin become stale. BP:113 acknowledges renewal but not this cost.
- **Repair:** Once a story is complete, store replacement synopsis reads in the detached ledger, bound to the unchanged packet revision. Don't rewrite `synopsis.md`.

**5. A `format` premiere faces contradictory tests (−2).**
- **Evidence:** BP:51 requires the reader to identify "the recurring rule". BP:109 requires local verdicts to meet the full catalog test from first-pass text. BP:86 forbids callback scope without a callback, while BP:136 says a premiere can be supported.
- **Counterexample:** A first cooking episode uses a three-ingredient rule once. A blind reader can identify the rule but cannot know that it recurs.
- **Repair:** Define the local test as "a repeatable rule and the constraint that shapes this solution". Reserve demonstrated recurrence for callback scope.

**6. Acceptance cases miss these boundaries (−1).**
- **Evidence:** BP:214-228 has no cases for a sibling-exposed reader, a silent action split across shots, or evidence renewal after import. BP:228 instead locks in the infeasible one-second rule.
- **Repair:** Add one case for each gap to the relevant module's test file, and replace the one-second case with tolerance-boundary cases.

## Falsification attempts that failed

- **Legacy revisions:** Conditional append (BP:92) matches the existing pattern at `synopsis-plan.js:100-101`.
- **Standalone callbacks:** The blueprint correctly identifies the serial-only rejection at `story-promises.js:54` and separates the callback path.
- **Inline allowlist:** BP:100 covers the rejection at `opening-hook.js:26-28`.

## Arithmetic

- 8/40 = 20%.
- 4 pairs × 2 strands × 2 videos = 16 releases, or eight weeks at two per week.
- P(at least 3 of 4) = (4+1)/16 = 31.25%.
- Score: 23+18+18+11+10+4 = 84.

## Unverified limits

- I could not check omitted code, including `synopsisCoverage`, `picturePlacements`, `performanceRevision`, existing locks and batch-write atomicity. Finding 3 depends partly on the first two.
- I did not verify the directive files, packaging, skill permissions, external citations or the claimed 110 queries.
- Whether any platform exports the matched counts is unknown. BP:206 appropriately makes that a precondition.
- No tests were run.

</details>

### Revision 6

Reviewer model usage: claude-opus-5-6

Blueprint SHA-256 `a536b54d4e0bcd9cc8a2a24d1dc9ef31e0ce1919cdb8e7575bd1a56b8e773c3e`

<details><summary>Reviewer response</summary>

# Adversarial review: blueprint 020

**Score: 83/100. One P1 is unresolved, so the 94 cap applies but does not bind.** I found no P0. This pass used only the supplied excerpts.

| Category | Score | Deductions |
|---|---:|---|
| Integration and compatibility | 24/25 | F7 −1 |
| Data integrity and revision safety | 17/20 | F2 −2, F8 −1 |
| Creative usefulness, ten motives | 17/20 | F5 −2, F6 −1 |
| Blind review and UI | 10/15 | F1 −4, F9 −1 |
| Measurement validity | 11/15 | F3 −2, F4 −2 |
| Testability | 4/5 | F10 −1 |
| **Total** | **83/100** | **−17** |

## Findings

`BP` is `docs/blueprints/020-return-viewing/blueprint.md`.

**F1, P1: The blind packet cannot support the required locators (−4).**
- BP:112 limits the packet to "audience text and opaque revision only". BP:108 requires each observation to carry a beat number, event key or shot ID.
- Positive support needs indexed observations with a location (BP:113), and raw observations may not be relabelled.
- *Counterexample:* a board reader correctly quotes the umbrella gesture but was never shown "S7". The reader cannot supply `at`, so support is unreachable. If the coordinator hands over `scenario.md` instead, its plan metadata may leak.
- The visible packet builder covers synopses only (`synopsis-plan.js:105`, `storyboard.ts:5775`). No proposed action produces a story or board packet.
- *Repair:* add a `packet` action for all three stages that returns audience text with neutral segment IDs. Resolve those IDs to beats, events and shots on the server. Test that it excludes private fields.

**F2, P2: Observed participation conflicts with its privacy rule (−2).**
- BP:89 stores a "public input reference" but says never to persist a commenter's identity. A comment permalink can lead directly to the commenter.
- The reference sits in `returnPlan`, so it enters `synopsis.md` and its revision hash. Removing it later changes the revision.
- *Repair:* store an opaque evidence ID in the plan. Keep the permalink in a deletable, editor-only record.

**F3, P2: Metric supersession is undecidable (−2).**
- BP:206 lets later data supersede earlier data within a "stable provider dataset", but quarantines conflicts between independent reports. It also says report IDs do not define providers.
- The fact fields in BP:202 include no provider or dataset ID.
- *Counterexample:* 8/40 through day 8 and 10/40 through day 9 arrive under different report IDs. Both supersession and quarantine are defensible.
- *Repair:* require `providerDatasetId`. Supersede only within it and quarantine conflicts across it.

**F4, P2: The pilot confounds treatment with strand and carries over between pairs (−2).**
- BP:212 appears to keep strands A and B across all four pairs, with each strand always receiving its own ending. A more appealing strand B could win every pair with no ending effect.
- Viewers retained by pair 1 can also enter pair 2's denominator, so the pairs are not independent. The descriptive label and later reversal reduce the harm, but nomination still depends on these signs.
- *Repair:* use fresh strands per pair with randomized endings, or counterbalance endings within strands and report carryover. Otherwise remove the nomination rule.

**F5, P2: Verified review is disproportionate to an advisory feature (−2).**
- Any stage or revision change needs a never-exposed reader, even for a typo (BP:121, BP:229). Isolation also spans source episodes (BP:123).
- Frequent iteration will exhaust eligible readers and leave panels pending, which weakens the authoring aid.
- *Repair:* offer a clearly labelled "informal read" tier with observations and no supported badge. Reserve the ledger protocol for verified credit.

**F6, P2: The flagship callback has weak added meaning (−1).**
- The example plan already has the dog notice the sacrifice and bring two umbrellas (BP:77–79). Heat then claims "the dog now notices first" (BP:185), and the fixture expects support for a recipient-to-giver reversal (BP:233).
- That reversal has already happened within Rain.
- *Repair:* end Rain before the dog reciprocates, or make Heat's change anticipation without a prompt.

**F7, P3: Legacy read deletion is not listed as an integration point (−1).** `production-workflow.ts:365` deletes `storyboardRead` when the story revision changes. BP:121 mentions registration only before *replacement*. Name this deletion path and register the reader first.

**F8, P3: The channel exposure index has no location or recovery rule (−1).** BP:123 requires one, but BP:112 defines only episode storage. Specify its path, authority and rebuild behavior.

**F9, P3: Status is ambiguous for a callback with only local motives (−1).** BP:114 says it "still needs" comparison, while BP:139 refers to "required history". State whether omission means pending.

**F10, P3: The metrics module and test file are unnamed (−1).** `CLAUDE.md:60–63` requires one matching test file per module. Name both, and add cases for F1 and F3.

## Claims that survived

- Appending the plan only when present preserves old revisions (`synopsis-plan.js:99–102`).
- `selectedSibling` addresses the serial-only rejection at `story-promises.js:54`.
- The silent-action resolver avoids the `pictures[0]` limitation (`scenario-continuity.js:330`).
- All ten motives have an on-screen instruction, failure example and observable test.

## Arithmetic

- Four pairs with one follow-up per source give 16 releases, or eight weeks at two per week.
- P(at least 3 of 4) = 5/16 = 31.25%.
- 8/40 = 20%, and ±15 minutes = 900 seconds.

## Unverified

- Unshown code, including any existing story or board packet builder. Finding one would reduce F1 to a documentation repair.
- Current locking, atomic writes, skill permissions and packaging.
- Linked blueprints, research citations and the 110-query claim.
- Whether any platform export supplies the matched counts.

</details>

### Revision 7

Reviewer model usage: claude-opus-5-6

Blueprint SHA-256 `00e77352e4ee3222a0fff527430e14b686cd6f96fd9cd8ae12b1fed1ccc604b7`

<details><summary>Reviewer response</summary>

# Adversarial review: blueprint 020, return viewing

**Score: 86/100.** There are no P0s and one unresolved P1, so the 94 cap applies but does not bind.

| Area | Score |
|---|---|
| Integration and backward compatibility | 23/25 |
| Data integrity and revision safety | 18/20 |
| Creative usefulness and motive coverage | 17/20 |
| Blind review and UI | 13/15 |
| Behavioral measurement validity | 11/15 |
| Testability | 4/5 |
| **Total** | **86/100** |

Line numbers without a filename refer to `blueprint.md`.

## Findings

**1. P1: the primary metric does not fit its own fact schema (measurement −3)**
- Line 212 defines fact windows as inclusive local dates. Line 224 defines them as half-open UTC instants, `[S,min(F,S+168h))`.
- **Counterexample:** S is Dec 1 at 12:00 and F is Dec 8 at 12:00.
  - Dates Dec 1–8 admit source views after F, which line 224 excludes.
  - Dates Dec 1–7 drop eligible views from Dec 8 morning.
- Line 212 also pins one release and edition, while continuation needs a source and a follow-up.
- **Repair:** add a `strand_continuation` fact variant with `startUtc`, `endUtc`, both release IDs, both editions and both plan revisions. Include them in the semantic key at line 216.

**2. P2: the timing rules conflict (measurement −1)**
- Lines 224 and 243 accept offsets up to ±900 seconds and report differing eligible seconds. Line 216 suppresses conclusions on "unbalanced observation windows".
- **Counterexample:** one arm is 900 seconds early and the other exact. The pair is both valid and suppressed.
- **Repair:** state that differences within the tolerance count as balanced for this metric.

**3. P2: newcomer isolation misses callback ancestry (blind review −2)**
- Line 131 checks the callback sibling, previous episode, incoming origins and serial ancestry. It does not explicitly include a callback's own callbacks.
- **Counterexample:** in the worked sequence (lines 194–196), Wind calls back to Heat, which calls back to Rain, and all three are standalone. A Rain-only reader can qualify as a verified newcomer for Wind while already knowing the pair's habit.
- The acceptance case at line 243 tests only Rain → Heat.
- **Repair:** traverse callbacks transitively with the same visited set, and add a Rain-reader-on-Wind rejection case.

**4. P2: neutral IDs do not reach the enclosing read (integration −2)**
- The reader sees only `{opaqueRevision, segments}` (lines 114, 125), and only `returnRead` locations are mapped back (lines 108, 116).
- The enclosing reads need internal locators:
  - `knowledge.beat` (`tools.ts:53`)
  - beat, event or shot values in `promiseRead.observations[].at` (`production-workflow.ts:36`)
- Capture freezes only `firstPass` (line 125). The blueprint never says who translates the other observations, or whether they are frozen before disclosure.
- **Repair:** accept neutral IDs for all blind observations, translate them through the same manifest, and freeze them at capture.

**5. P2: lock order is incomplete for existing writers (data integrity −2)**
- Line 131 requires the channel lock before any episode mutex. Line 129 puts document and workflow writes under the episode mutex, yet they must register reader use before replacing legacy reads. That includes the deletion at `production-workflow.ts:365`.
- The authoritative journal is channel-level (line 133).
- **Counterexample:** a workflow write holds the episode mutex and then needs the channel lock, while a capture holds the channel lock and waits for that episode. They deadlock, or the write appends to the journal without the lock.
- **Repair:** require any write that may replace a read to take the channel lock first, and add a concurrent capture and stage-reset test.

**6. P2: the flagship example fails its own test (creative −2)**
- The example selects `relationship` with default local scope (lines 74, 86). Line 53 requires different treatment "with a before and after".
- The quoted actions show the cat sheltering the dog, then shaking off rain. Neither shows treatment changing.
- The UI sample says "The dog has learned to look after the cat" at beat 3 (line 170), contradicting the beat 3 quote (line 79).
- It also places the payoff at beat 2 (line 169), when the cat is still in the rain and "can both get home dry" is unanswered (line 68).
- **Repair:** make `emotion` primary for Rain, or add a reciprocal act. Then align the payoff and UI text.

**7. P3: the participation contract is loose (creative −1)**
- `input` is required for participation (line 89) but absent from the field list at line 85. Vote field names are undefined.
- `participation_unverified` is missing from the repair table (lines 178–186).
- **Repair:** add one complete observed-vote fixture and a repair row.

**8. P2: the review slice is too large to accept incrementally (testability −1)**
- Slice 2 (line 231) combines projection and UI with reservations, the journal, disclosure, renewal and attestation.
- **Repair:** ship projection, panel and informal reads first, then the verified ledger with its own exit criteria.

**Arithmetic:** deductions are 3+1+2+2+2+2+1+1 = 14, and 100 − 14 = 86.

## Attacks that failed

- **Legacy revisions:** appending the plan only when present preserves them (line 92, `synopsis-plan.js:99-102`).
- **Standalone callbacks:** `history` rejects non-serial sources (`story-promises.js:54`), and line 100 correctly extracts a neutral prefix.
- **Silent multi-shot actions:** line 96 avoids the `pictures[0]` assumption at `scenario-continuity.js:330`.
- **Malformed plans:** line 104 validates before the warning downgrade at `revise-story-documents.js:82`.
- **Pilot schedule:** eight strands with two releases each fill 16 slots over eight weeks.

## Unverified limits

- I reviewed the supplied excerpts only. I did not open files, run tests or check research links.
- Unseen: `picturePlacements`, `performanceRevision`, existing lock code, the blind export, plugin packaging and `test-layout` matching for skill modules.
- I could not confirm whether worktrees share one `data/` root. If they do not, the journal and locks cannot detect cross-worktree reader reuse.
- I could not confirm that any platform exports the matched counts. Line 222 correctly skips the pilot without them.

</details>

### Revision 8

Reviewer model usage: claude-opus-5-6

Blueprint SHA-256 `59c557643c7df945bb323758f51efdf36035aa2b4114ba3dd9f40add0ba3f5b7`

<details><summary>Reviewer response</summary>

# Verdict: 88/100

I found no P0 or P1, so the 94 cap does not apply. This pass used only the supplied excerpts, and I ran nothing.

| Area | Score |
|---|---|
| Integration and backward compatibility | 21/25 |
| Data integrity and revision safety | 19/20 |
| Creative usefulness and motive coverage | 18/20 |
| Blind review and UI | 12/15 |
| Behavioral measurement validity | 14/15 |
| Testability | 4/5 |
| **Total** | **88/100** |

Below, `BP` means `docs/blueprints/020-return-viewing/blueprint.md`.

## Findings

**1. P2: The stateful review ledger has no owning module (integration −2, testability −1).**
- `BP:165` defines `return-viewing.js` as a pure projection.
- `BP:252`, `BP:256` and `BP:260` place capture races, disclosure and journal persistence in its test file.
- `CLAUDE.md:60-63` requires tests to follow modules, and locks and atomic writes cannot live in a pure projection.
- **Repair:** Name a ledger module and its matching test file. Keep projection tests separate.

**2. P2: Informal review ships without a data contract (blind review −2).**
- Slice 2 delivers informal reads and a panel (`BP:245`), and `BP:117` requires a permanent informal label.
- The projection's review field allows only pending, supported, disputed or stale (`BP:173`). "Editorial notes" has no path or schema.
- **Counterexample:** An informal reader wants nothing more. Slice 2 must test this, but the result can only appear as pending, which hides it, or as disputed, which looks verified.
- **Repair:** Add a separate `informalReads[]` with storage path, revision, reader and observations. Never feed it into verified status.

**3. P2: Journal failure during ordinary writes is undefined (integration −1, data integrity −1).**
- `BP:140` requires exposure registration before a legacy read is deleted, and `BP:142` puts existing writers under the channel lock.
- A normal story completion can delete `storyboardRead` (`production-workflow.ts:365`).
- **Counterexample:** The journal is unwritable. The completion must either fail, despite `BP:163` saying an absent optional read never blocks production, or proceed and lose exposure history.
- **Repair:** Specify the failure behavior. For example, preserve the old read in the workflow record and let the write continue. Hold verified credit pending until the journal is reconciled.

**4. P2: Reader authentication is required but not defined (blind review −1).**
- `BP:121` says to authenticate the isolated reader, while `BP:140` takes identity from the coordinator. No credential, session binding or minimum assurance is given.
- **Counterexample:** A coordinator assigns a new ID to a reader who has file access and has already opened `synopsis.md`. The ledger sees an eligible reader.
- `BP:140` admits that aliases are undetectable, and `BP:246` falls back to informal without trusted identity. That containment keeps this below P1.
- **Repair:** Define the accepted assurance and tool restrictions, or call it "coordinator-attested" instead of authenticated.

**5. P2: Mixed plugin versions are not addressed (integration −1).**
- Current code omits unknown plan data from its digest (`synopsis-plan.js:99-102`) and compares `reading.revision` with the result (`:110`).
- **Counterexample:** A new session saves a `returnPlan`. An older plugin computes a different revision and reports `synopsis_read_incomplete` on a valid episode.
- Legacy episodes on new code are handled correctly.
- **Repair:** State a minimum reader version and add a downgrade warning.

**6. P2: Motive selection guidance is thin (creative −1).**
- `BP:21` asks writers to choose a motive, but starting recommendations cover only character-led and educational series (`BP:12`).
- The catalog explains how to execute all ten motives, not when to prefer one. Consequence versus progress, or mystery versus perspective, is left to guesswork.
- **Repair:** Add "use when" and "avoid when" fields to each entry.

**7. P2: Provider withdrawal cannot be told apart from missing data (measurement −1).**
- `BP:230` says a missing cell never erases a value, but a provider withdrawal suppresses the series. `BP:224` offers only null, with no status or reason field.
- **Counterexample:** After a mature 8/40, a later snapshot contains null. Importers may validly retain or suppress 8/40.
- **Repair:** Add an explicit `availability` enum with observed, missing, withheld and withdrawn. Test each transition.

**8. P3: Catalog content is incomplete (creative −1).**
- `BP:32` requires Korean labels, but none are supplied.
- A proposed participation test needs distinct alternatives (`BP:59`), yet its input permits only mode and one suggestion (`BP:101`).
- **Repair:** Supply the labels and allow optional `alternatives[]` for proposed input.

## Challenges that held

- **Legacy digests:** The plan is appended only when present (`BP:91`).
- **Callbacks:** `BP:109` separates sibling checks from the serial-only path in `story-promises.js:54`.
- **Silent actions:** `BP:105` avoids the `pictures[0]` limitation at `scenario-continuity.js:330`.
- **Cliffhangers:** The worked example answers in beat 1, matching `story-promises.js:126`.
- **Arithmetic:** 8/40 is 20%. Eight strands × two releases is 16, or eight weeks at two per week. Fifteen minutes is 900 seconds. The 32–17 vote has a unique winner.

Deductions by finding are 3+2+2+1+1+1+1+1 = 12, so 100−12 = 88.

## Unverified limits

- Omitted code, including `performanceRevision`, `picturePlacements`, `storyboard-html.js`, `check-scenario.js` and the existing lock implementation.
- Skill flows, `review-recent`, directive files and linked blueprints.
- Research links and claims, and whether any platform exports the matched counts the pilot needs. `BP:236` correctly skips the pilot without them.

</details>

### Revision 9

Reviewer model usage: claude-opus-5-6

Blueprint SHA-256 `9e90d33e350f6e6f72cf4f421d65c3d3da76366ba14ee97241dd82fd91d9bb26`

<details><summary>Reviewer response</summary>

# Adversarial design review: 020-return-viewing

**Score: 88/100.** One P1 is unresolved, so the 94 cap applies but does not bind. I found no P0.

| Area | Score | Deductions |
|---|---:|---|
| Integration and backward compatibility | 21/25 | F1 −3, F5 −1 |
| Data integrity and revision safety | 18/20 | F1 −2 |
| Creative usefulness, ten motives | 19/20 | F6 −1 |
| Blind review and UI | 13/15 | F2 −1, F3 −1 |
| Behavioral measurement validity | 13/15 | F4 −2 |
| Testability | 4/5 | F7 −1 |

Arithmetic: 21+18+19+13+13+4 = 88, and 100−12 = 88.

## Findings

**F1 · P1 · The old-client boundary is undetectable, and its stated failure mode is wrong (−5)**

`blueprint.md:124` requires every participating writer to report its capability, and says an older client "will reject a new revision". It defines no mechanism for detecting a client that never reports.

- **It does not reliably reject.** An old `assessSynopsis` omits `returnPlan` from its digest (`synopsis-plan.js:99-102`), so the read revision mismatches (`:110-111`). However, `revise-story-documents.js:76-82` downgrades those findings to warnings. On the excerpted path, a changed document can continue toward the write. Rejection appears later, at story completion (`production-workflow.ts:355`).
- **It can create false eligibility.**
  1. After enrollment, an old client records reader R's storyboard read.
  2. A changed story revision deletes that read (`production-workflow.ts:365`), with no lock or journal entry.
  3. R then requests a packet. Neither the journal nor the retained records show the exposure.

The tombstones in `blueprint.md:175` only help writers that know about them.

*Minimal repair:* Correct the rejection claim. Journal the document and workflow digests after every enrolled write. Before each packet, capture or support decision, compare them with the current bytes. An unexplained mismatch suspends verified credit until audited re-enrollment. State that an old client's change and revert between checks remains undetectable, or isolate enrolled roots from old clients.

**F2 · P2 · Staged answers are not frozen between prefixes (−1)**

`blueprint.md:146` supports pause-before-choice prefixes, but capture requires the *final* prefix (`:148`) and freezes one complete envelope (`:150`).

*Counterexample:* A reader predicts the choice, sees the outcome in the next prefix, then revises the prediction before capture. The digest is valid, but the answer is contaminated.

*Minimal repair:* Append and hash each prefix's answers before issuing the next one. The final envelope must reference those digests unchanged.

**F3 · P2 · Reader identity is undefined for agent readers (−1)**

`blueprint.md:163` records both a stable host principal and a unique session. Line 165 then bars reuse by "reader ID" without saying how it derives from either.

*Counterexample:* Several isolated agents run under one host account.
- Keyed by principal, the first read blocks every later stage.
- Keyed by session, a returning human evades exclusion.

The informal fallback (`:277`) limits the damage.

*Minimal repair:* Define separate human and agent identity rules. Key humans by person. Key agents by an attested fresh context, and record the shared model or account as a disclosed limitation.

**F4 · P2 · Routine withholding can suppress valid data indefinitely (−2)**

`blueprint.md:255` makes `withheld` override values across datasets until the same provider issues a reinstatement referencing the marker. Line 261 separately says a later `dataThrough` automatically supersedes an earlier snapshot, and that withdrawal lasts until a "verified replacement".

*Counterexample:* A day-five cell is withheld for low volume, then a mature 8/40 arrives. Line 255 keeps it hidden unless the provider issues a reinstatement, which an ordinary export may not contain. One dataset's privacy threshold also hides another's valid count.

*Minimal repair:* Scope `withheld` to its dataset and snapshot, and let a later mature observation supersede it. Reserve cross-dataset suppression and explicit reinstatement for `withdrawn`.

**F5 · P2 · The projection contract is incomplete (−1)**

The field table (`blueprint.md:198-205`) omits `informalReads[]`, which line 138 requires. It also gives no fields for reason alignment, per-motive verdicts or context assessments, although lines 183 and 194 require displaying these dimensions. Three surfaces could implement incompatible shapes.

*Minimal repair:* Publish one strict `returnCoverage` schema covering these fields, including the unenrolled state.

**F6 · P3 · The flagship example blurs its motive (−1)**

The Rain plan selects `emotion`, but its reason asks which pet will notice next time (`blueprint.md:87-94`). That fits `relationship` better. The UI example gives a different, genuinely emotional reason (`:212`). This muddies `reasonMatch`.

*Minimal repair:* Use the tenderness reason in both places.

**F7 · P3 · Acceptance cases miss these failures (−1)**

Line 295 names a legacy-only client and observed → withheld, but not an unjournaled legacy deletion, withheld → later observed, or a revised prefix answer.

*Minimal repair:* Add one case for each to the planned module test files.

## Falsification attempts that failed

- **Legacy revisions:** Appending the plan only when present follows the existing `promises` pattern (`synopsis-plan.js:101`).
- **Standalone callbacks:** The proposed helper avoids the serial-only restriction at `story-promises.js:54`.
- **Silent actions:** The proposal addresses the `pictures[0]` limitation at `scenario-continuity.js:329-330`.
- **Early returns:** It covers the field allowlist and pending-read exits (`opening-hook.js:26,50`; `synopsis-plan.js:106-108`).
- **Pilot schedule:** Four pairs × two strands × two releases = 16, matching eight weeks at two per week.

## Unverified limits

- I reviewed only the supplied excerpts and ran nothing.
- I could not inspect the rest of the write path, `performanceRevision`, beat-span resolution, existing locks, the pause protocol, directive files or `AGENTS.md`.
- I did not check the research links, the 110-query claim, or whether any platform exports matched cohort counts. The blueprint skips the comparison pilot without them (`:267`).

**Verdict:** Revise before approval. F1 is the only capping issue. Slice 1 could proceed once the compatibility claim is corrected; verified review should wait for F1–F3.

</details>

### Revision 10

Reviewer model usage: claude-opus-5-6

Blueprint SHA-256 `cfdc3d3dcd8447c93b9b0296ff68a508746d0e58f0662d362b80577e2ae82456`

<details><summary>Reviewer response</summary>

# Adversarial review: 020-return-viewing

**Score: 87/100.** Two P1s are unresolved, so the 94 cap applies but does not bind. I found no P0. I reviewed only the supplied excerpts and executed nothing.

| Area | Score | Deductions |
|---|---:|---|
| Integration and compatibility | 22/25 | #1 −2, #3 −1 |
| Data integrity and revision safety | 18/20 | #2 −1, #4 −1 |
| Creative usefulness and ten motives | 18/20 | #5 −1, #6 −1 |
| Blind review and UI | 11/15 | #1 −2, #2 −2 |
| Behavioral measurement | 14/15 | #7 −1 |
| Testability | 4/5 | #8 −1 |
| **Total** | **87/100** | **−13** |

## Findings

Unprefixed line numbers refer to `blueprint.md`.

**#1, P1: The strict projection cannot carry data the UI must show (−4).** Line 217 requires "exactly" the listed fields, but other clauses need more:
- `blueprint.md:104` requires original and performed text to be shown separately. Anchor rows have one `passage`.
- `:228` shows the prior quote beside the current one. History holds only `{status, sourceRevision?, releaseVerified}`.
- `:221` shows predicted newcomer burden. Neither the plan (`:99`) nor the projection has such a field.
- `:144` records informal `missingContext[]`, but the informal projection drops it. The default tier therefore loses the fact that `:238` says to show.

*Counterexample:* an adapted umbrella gesture with a verified callback either fails schema validation or loses its evidence.

*Repair:* add `sourcePassage`, `performedPassage` and adaptation status to anchors, `priorAnchor` to history, and `missingContext[]` to informal rows. Define newcomer burden as a field or delete it.

**#2, P1: Known non-newcomers can earn newcomer support (−3).** Eligibility at `:173` checks only the callback sibling, previous episode, incoming origins and their ancestry. Callbacks are optional (`:101`), and order is never inferred.

*Counterexample:* Heat reuses Rain's pair but omits the callback. A recorded Rain reader fills gaps from memory, reports no missing context, and passes. The channel journal (`:175`) already holds the disqualifying exposure. The repair at `:239`, "keep the current episode independent", removes the exclusion altogether.

*Repair:* check all recorded channel exposure. Reject any prior reader for newcomer credit, or downgrade the result to "dependency-isolated, not channel-new" and display that label.

**#3, P2: Action contracts are incomplete (−1).** `sealPrefix` requires a reservation ID (`:150`), yet the packet returns only `{opaqueRevision, segments}`. No separate coordinator response is defined. Line 104 stores `adaptations[]` in the comparison, but the compare contract at `:159` never lists it.

*Repair:* define separate coordinator and reader envelopes, and publish one input/output table for every action.

**#4, P2: The enrolled board-writing path is unnamed (−1).** Lines 126–128 require exclusive service writes and suspend credit after unknown changes to journaled inputs, including the board. The blueprint names no authorized writer for `scenes.js`.

*Counterexample:* if an agent edits `scenes.js` directly, ordinary board work suspends verification and forces audited reenrollment.

*Repair:* name the journaled board-write operation, or declare storyboard verification unavailable until one exists.

**#5, P2: Poll claims have no structural discriminator (−1).** Line 116 requires `vote` for poll claims, but observed input has no claim type.

*Counterexample:* "Viewers chose the wider boat" with `vote` omitted passes structural validation. Only the editor's later judgment could catch it.

*Repair:* require `claim: "suggestion" | "poll"` and make `vote` mandatory for `poll`.

**#6, P3: The catalog is not fully authored (−1).** Line 32 requires a viewer question per entry. The tables supply noun phrases instead. Korean copy covers labels only, although `:288` requires verification in both languages.

*Repair:* add ten viewer questions and specify which fields are localized.

**#7, P3: The pilot covers a narrow intervention (−1).** Line 279 compares restored routine with a reciprocal habit. That tests one relationship-style ending, not the catalog or the authoring workflow.

*Repair:* state this limit beside every pilot result.

**#8, P3: Acceptance cases miss the P1 failures (−1).** Line 301 tests a Rain reader on Heat only with a callback. Line 309 validates projection fixtures without requiring adapted text, prior quotes or informal missing context.

*Repair:* add one callback-free exposure case and one fully populated projection fixture.

## Falsification attempts that failed

- **Legacy digests:** conditional appending matches `synopsis-plan.js:99–102`. Mandatory `promises.main` avoids positional ambiguity.
- **Early return:** `:133` addresses the pending-read exit at `synopsis-plan.js:106–108`.
- **Warning downgrade:** `:136` validates before `revise-story-documents.js:82`.
- **Sibling extraction:** `:132` retains the serial source pin from `story-promises.js:48–49`.
- **Silent shots:** `:120` explicitly avoids the `pictures[0]` limitation at `scenario-continuity.js:330`.
- **Read deletion:** `:171` covers `production-workflow.ts:365`.
- **Arithmetic:** 8/40 is 20%. Eight strands × two releases = 16, or eight weeks at two per week. 32 beats 17, and 900 seconds is 15 minutes.

## Unverified limits

- Unseen code: `performanceRevision`, `completed`, `picturePlacements`, `check-scenario.js`, `storyboard-html.js`, locking and existing `scenes.js` writers.
- Whether any host can attest reader isolation or enforce exclusive writes. Otherwise, the verified tier stays disabled.
- Whether any platform exports the matched counts for `strand_continuation`. The blueprint correctly skips the comparison without them.
- External research links and their characterizations.

Repairing #1 and #2 removes the cap.

</details>

### Revision 11

Reviewer model usage: claude-opus-5-6

Blueprint SHA-256 `e33f9b5e7394f8a825ebd1845daecba84cb8623254b95d97a9b19862ca827b61`

<details><summary>Reviewer response</summary>

# Adversarial re-review: 020-return-viewing

**Score: 91/100.** One P1 is unresolved, so the 94 cap applies but does not bind. I found no P0. I reviewed only the supplied excerpts and executed nothing.

| Area | Score | Deductions |
|---|---:|---|
| Integration and compatibility | 21/25 | #1 −3, #2 −1 |
| Data integrity and revision safety | 19/20 | #3 −1 |
| Creative usefulness and ten motives | 19/20 | #4 −1 |
| Blind review and UI | 14/15 | #5 −1 |
| Behavioral measurement | 14/15 | #6 −1 |
| Testability | 4/5 | #7 −1 |
| **Total** | **91/100** | **−9** |

## Prior findings

Unprefixed line numbers refer to `blueprint.md`.

| Earlier issue | Current result |
|---|---|
| Projection lacked required fields | Fixed for adaptation, prior quote and missing context (`:253`). A separate gap remains, #5 |
| Callback omission hid exposure | Fixed by channel-wide exclusion (`:209`). The cutoff wording adds #3 |
| Incomplete action contracts | Review actions fixed (`:173–190`). Enrollment is still missing, #2 |
| Unnamed board writer | Fixed on paper (`:145`). The cited code is outside the excerpts |
| Undeclared polls | Fixed (`:131`) |
| Missing viewer questions | Supplied (`:64–75`). Two have semantic problems, #4 |
| Narrow pilot not disclosed | Fixed (`:319`) |
| Missing regression cases | Fixed for the earlier issues (`:347`) |

## Current findings

#1, #5 and #6 were also present in the previous revision, and I missed them then.

**#1, P1: Default persistence is contradictory (−3).** Line 141 says shared roots without controlled writers default to "legacy-only writes and preview". But `:23` saves the selected plan, `:253` assigns informal status to saved plans without enrollment, and `:324` requires working saved views.

*Counterexample:* `CLAUDE.md:117` says multiple sessions work in this repo simultaneously. Under `:141`, an ordinary unenrolled root cannot persist `returnPlan`, which disables saved informal review. Under `:253`, it can. Implementers cannot satisfy both.

*Repair:* state that upgraded clients may save v1 plans on unenrolled roots after the compatibility warning, with informal status only. Reserve exclusive-writer requirements for verified enrollment.

**#2, P2: Verified enrollment has no operational interface (−1).** Lines 141–143 require operator confirmation, an initial inventory, a capability handshake, recovery and audited reenrollment. The action table (`:177–188`) defines none of these.

*Counterexample:* after an unknown board edit suspends enrollment, no specified action can restore it.

*Repair:* add `enroll`, `status`, `recover` and `reenroll` contracts with authority, expected state and receipts.

**#3, P2: Exposure cutoffs conflict (−1).** Line 209 checks channel exposure "using the reservation sequence as cutoff". Line 207 disqualifies exposure before capture.

*Counterexample:* a human reserves Heat at sequence 10, sees Rain at 11, then captures Heat at 12. The reservation cutoff misses event 11, while the capture rule rejects it. Line 207 also says reservation occurs "on capture", whereas `:165` puts it before packet issue.

*Repair:* reserve at packet issue. At capture, reject every channel exposure sequenced before capture except that reservation's own packet and seals.

**#4, P3: Two viewer questions misstate their motives (−1).**
- Emotion asks about "warmth" (`:73`), although its use case is any recurring feeling (`:58`). Comedy or suspense fits the motive but not the question.
- Participation asks "Did our suggestion work?" (`:74`), even for fictional or proposed input, which cannot claim a real selection (`:118`).

*Repair:* use "Can I feel that way again?" and provide participation questions by input mode, in both languages.

**#5, P2: Delivery state is absent from the strict projection (−1).** The panel shows "Final cut unchecked" (`:262`), and `:255` changes delivery status when an edit removes the cue. The "exactly" defined schema (`:253`) has no current-cut field. `releaseVerified` belongs to callback history.

*Counterexample:* a supported storyboard whose cue was cut has no typed state for that result.

*Repair:* add `delivery: {status, editionDigest?, checkedAt?}`, or define a separate adapter contract joining release receipts to the panel.

**#6, P2: Retention points lack a unique data contract (−1).** Line 299 compares opening and payoff retention. Neither the fact fields (`:303`) nor the semantic key (`:309`) explicitly includes playback position. The release receipt (`:313`) has no payoff timecode.

*Counterexample:* retention at 3 and 40 seconds can share a semantic key. Their different values would then quarantine each other.

*Repair:* add a `retention_point` variant with position, edition duration and retention definition. Include position in the key and bind the payoff timecode to the edition.

**#7, P3: Tests miss these boundaries (−1).** No listed case covers a saved plan on an unenrolled shared root, exposure between reservation and capture, or two retention positions in one edition.

*Repair:* add one compact case for each in its module's existing or proposed test file.

## Falsification attempts that failed

- Conditional digest appending preserves plan-free revisions (`synopsis-plan.js:99–102`).
- Serial source pins remain mandatory after helper extraction (`:149`, `story-promises.js:48–49`).
- Validation precedes the pending-read return and warning downgrade (`:150`, `:153`).
- All ten IDs appear in all four motive tables.
- Arithmetic holds: 8/40 is 20%, 16 releases at two per week take eight weeks, and 900 seconds is 15 minutes.

## Unverified limits

- `storyboard.ts` around line 2616, other `scenes.js` writers, and unseen loaders and locks.
- Host attestation, exclusive-write enforcement and crash durability.
- Availability of matched platform exports. The blueprint correctly skips the pilot without them.
- Research links, their characterizations and the 110-query count.

Repairing #1 removes the cap.

</details>

### Revision 12

Reviewer model usage: claude-opus-5-6

Blueprint SHA-256 `c6bf7421d41e704f224d76a27320e8c6fa7d6cb2fe033d2749ccd8467314246d`

<details><summary>Reviewer response</summary>

# Adversarial re-review: 020-return-viewing

**Score: 94/100.** I found no unresolved P0 or P1. The 94 comes from itemized deductions, not the cap. I reviewed only the supplied excerpts and executed nothing.

| Area | Score | Deductions |
|---|---:|---|
| Integration and compatibility | 24/25 | #1 −1 |
| Data integrity and revision safety | 19/20 | #2 −1 |
| Creative usefulness and ten motives | 19/20 | #3 −1 |
| Blind review and UI | 14/15 | #4 −1 |
| Behavioral measurement | 14/15 | #5 −1 |
| Testability | 4/5 | #6 −1 |
| **Total** | **94/100** | **−6** |

## Prior findings

Unprefixed line numbers refer to `blueprint.md`.

| Earlier issue | Current result |
|---|---|
| Unenrolled persistence contradiction (P1) | Fixed. Shared roots may save plans and informal reads (`:141`) |
| No enrollment interface | Fixed (`:192–202`). One activation conflict remains, #1 |
| Exposure cutoff conflict | Fixed for reservation and capture (`:219–221`) |
| Misleading viewer questions | Fixed (`:73–74`). The emotion guidance itself is still narrow, #3 |
| No delivery field | Added (`:266`), but its receipt is underspecified, #4 |
| Retention positions collide | Fixed in the key (`:318`). Position encoding adds #5 |
| Missing boundary tests | Fixed for those cases (`:364`) |

## Current findings

**#1, P2: Enrollment rules conflict for existing channels (−1).** Line 202 refuses activation with "unresolved provenance". Line 221 allows old episodes without audit history through an audited start and a new isolated reviewer.

*Counterexample:* a channel holds legacy reads with free-text `readerId` values (`production-workflow.ts:96`). Those identities may never be resolvable. Line 202 can block enrollment permanently, while `:221` provides a route forward.

*Repair:* block activation only for unresolved inventory or transactions. Record unknown legacy exposure in the baseline and apply `:221` per reader.

**#2, P2: Evidence withdrawal cannot revoke verification (−1).** Line 118 requires deleting the source locator and marking verification unavailable. `attestInput` accepts only `verified` or `contradicted` (`:231`), and attestations never hash the locator.

*Counterexample:* an editor verifies a suggestion, then its author withdraws it. Deleting the locator changes no attested digest, so the latest record remains `verified` and can still earn support. I missed this in earlier passes.

*Repair:* add an append-only `unavailable` verdict with a withdrawal reason. Commit it before deleting the locator, and project it as pending.

**#3, P3: Emotion guidance covers only care rituals (−1).** The use case is any recurring feeling (`:58`). The instruction requires changing who offers or receives a ritual (`:43`), and the test requires a performed ritual (`:88`).

*Counterexample:* a comedy episode that reliably produces laughter without a ritual fails the full test. The premiere example also keeps the cat as giver in both cues (`:107–108`), contrary to `:43`.

*Repair:* ask for "a repeatable emotional trigger with one changed condition". Keep the care ritual as an example.

**#4, P2: The cut receipt lacks a complete contract (−1).** Line 266 introduces an editor cut receipt but names no writer action or strict schema. It records cut hash and plan digest, then joins by hash "and revision", which is not among the recorded fields. Its single status also covers two cues.

*Counterexample:* an edit keeps `recognition` and removes `change`. Neither `present` nor `removed` identifies what survived. Line 268 adds "unverified", which is not an allowed status.

*Repair:* define a locked `recordCutCheck` operation with edition, plan and board revision, per-role status, editor, timeline and timestamp. Align `:268` with the enum.

**#5, P2: Retention encoding can lose the provider's position (−1).** Line 318 requires integer `playbackMs` strictly below `durationMs`, preserves provider precision and forbids interpolation. It has no native position or bucket field.

*Counterexample:* a source reports percentage buckets. A payoff at 40,000 of 60,000 ms falls at 66.67%, between whole-percent points. Converting a bucket implies false precision, and a 100% endpoint is invalid.

*Repair:* store the native position, unit and bucket bounds. Put those in the semantic key and derive milliseconds for display only. Define whether the payoff uses its containing bucket.

**#6, P3: Tests omit the new failure boundaries (−1).** No listed case covers withdrawal after verification, one surviving cue, enrollment with unidentifiable legacy readers, or bucketed retention.

*Repair:* add one compact case for each in the corresponding module's test file.

## Falsification attempts that failed

- **Legacy revisions:** conditional appending preserves plan-free digests (`synopsis-plan.js:99–102`).
- **Serial history:** the source revision pin remains mandatory (`:149`, `story-promises.js:48–49`).
- **Invalid saves:** validation precedes the warning downgrade and writes (`:153`).
- **Exposure race:** an event at sequence 11 between reservation 10 and capture 12 disqualifies the reader.
- **Motive coverage:** all ten IDs appear in all four motive tables.
- **Arithmetic:** 8/40 is 20%. Sixteen releases at two per week take eight weeks, and 900 seconds is 15 minutes.

## Unverified limits

- The writer near `storyboard.ts:2616`, other board writers, unseen loaders, locks and crash durability.
- Host attestation and exclusive-write enforcement.
- Actual retention granularity and matched-cohort exports. The blueprint correctly skips the pilot without a valid sample.
- Research links, their characterizations and the 110-query count.

</details>

### Revision 13

Reviewer model usage: claude-opus-5-6

Blueprint SHA-256 `49b3889a3d3e4a6f55ef1203d8b67db807f2caa86c8109938e23c03afcabbaf9`

<details><summary>Reviewer response</summary>

# Adversarial re-review: 020-return-viewing

**Score: 95/100.** I found no unresolved P0 or P1, so the cap does not apply. I reviewed only the supplied excerpts and executed nothing.

| Area | Score | Deductions |
|---|---:|---|
| Integration and compatibility | 24/25 | #1 −1 |
| Data integrity and revision safety | 19/20 | #2 −1 |
| Creative usefulness and ten motives | 19/20 | #3 −1 |
| Blind review and UI | 14/15 | #4 −1 |
| Behavioral measurement | 14/15 | #5 −1 |
| Testability | 5/5 | None |
| **Total** | **95/100** | **−5** |

## Prior findings

Unprefixed line numbers refer to `blueprint.md`.

| Earlier issue | Current result |
|---|---|
| Legacy names could block enrollment | Fixed (`:203`) |
| Withdrawal left verification active | Fixed after comparison (`:232`). The earlier case remains, #2 |
| Emotion covered only care rituals | Instruction and test fixed (`:43`, `:88`) |
| Cut receipt lacked a contract | Writer, schema and role rows added (`:188`, `:282`). Cut selection remains undefined, #4 |
| Retention position lost precision | Fixed with native points and buckets (`:323–325`) |
| Missing boundary tests | Fixed for all earlier cases (`:373`) |

## Current findings

**#1, P3: Tier is undefined for suspended channels (−1).** Line 267 assigns tiers "without enrollment", but not when enrollment is suspended or recovering. Review must be null outside the verified tier.

*Counterexample:* a channel with a supported comparison becomes suspended. One adapter emits `verified` with pending review, while another emits `informal` with null review. Both can claim compliance, although `:251` requires the same projection on every surface.

*Repair:* define tier and review output for every channel state. For suspension, emit `verified` with pending review and a `verification_suspended` finding.

**#2, P2: Withdrawal before comparison has no valid record (−1).** Line 232 permits `attestInput` "after local comparison" and includes `comparisonDigest`. It also requires recording `unavailable` before deleting the private locator.

*Counterexample:* a contributor withdraws after the plan is saved but before any reader comparison. The required digest does not exist, so the prescribed deletion order cannot be followed. Credit stays blocked, but the privacy request stalls or bypasses the contract.

*Repair:* add `withdrawInput`, keyed by evidence ID and expected ledger head. Allow it at any time, without a comparison and regardless of enrollment state.

**#3, P3: Fictional participation asks an unsupported question (−1).** Line 74 asks "Which option will they pick?" Line 131 permits only `mode` and `suggestion` for fictional input, with no alternatives.

*Counterexample:* a valid fictional plan contains one suggestion, "Widen the boat." The displayed question promises a choice that neither the plan nor the episode must contain.

*Repair:* ask "Will the suggestion work?" in both languages, or require visible alternatives for fictional input.

**#4, P2: The projection cannot identify the current cut (−1).** Lines 267 and 282 compare receipts with the "selected cut" and "current file". No source for that selection is named, and `delivery` holds only one edition.

*Counterexample:* an episode has separate YouTube and TikTok encodes. Checking one makes the other's receipt mismatched, so status depends on an unspecified selection. A story reader cannot derive `stale` without knowing which file is current.

*Repair:* name the authoritative edit-selection record and its owner. Key checks by edition or platform, and expose one delivery row per selected cut. Otherwise, explicitly limit the panel to one named master.

**#5, P2: Segment retention can compare different periods (−1).** Line 325 requires matching positions, definition and edition, but not matching reporting dates, time zone or non-segment filters.

*Counterexample:* new-viewer retention from days 1–7 can be compared with returning-viewer retention from days 22–28. A traffic-source shift could then look like newcomer confusion. This gap predates the current revision, and I missed it earlier.

*Repair:* require identical dates, time zone, value unit and non-segment filters, plus mature coverage for both segments. Otherwise mark the comparison unavailable.

## Testability

Module ownership, fixtures and failure boundaries are concrete enough for full credit. Each repair above needs one regression case, but I did not deduct twice for the same contract gap.

## Falsification attempts that failed

- **Legacy digests:** conditional appending preserves plan-free revisions (`synopsis-plan.js:99–102`).
- **Serial history:** extraction retains the mandatory source pin (`:149`, `story-promises.js:48–49`).
- **Malformed plans:** validation precedes the warning downgrade and all writes (`:153`).
- **Exposure race:** events between reservation and capture disqualify the reader (`:222`).
- **Withdrawal replay:** a recorded withdrawal overrides older positive verdicts (`:232`).
- **Partial edits:** recognition and change have separate cut rows (`:282`).
- **Arithmetic:** 40,000/60,000 is 66.67%, inside [66%,67%). Also, 8/40 is 20%, and 16 releases at two per week take eight weeks.

## Unverified limits

- The existing edit-selection record, the writer near `storyboard.ts:2616` and other board writers.
- Unseen loaders, lock behavior and crash durability.
- Host attestation and exclusive-write enforcement.
- Provider support for matched cohorts and segmented retention. The blueprint correctly skips the pilot without a valid sample.
- Research links, their characterizations and the 110-query count.

</details>
