# Keep the episode's promise from synopsis to shot

Design proposal · Social Flow 0.136.2 at `0ffd1ec5` · 2026-12-13

## 1. Decision and evidence

**Have the writer name what this episode will answer. Have a reader reconstruct the answer from the performance. Show the director exactly where the two accounts diverge.** For an explicit serial, track the new question separately and bring it back at the next opening. A complete ending is always available.

Keep the five story stages, the beat sheet, the existing independent reads and the current authoring stages. Add a short question-and-evidence table to those handoffs. Build it from the same events and shot passages the plugin already checks. No new skill, MCP tool, automatic score, full-episode review run or generation permission is needed.

### What happens today

| Surface | Existing behavior | Gap to close |
|---|---|---|
| [Writer entry point](../../../skills/story/SKILL.md) and [board planning](../../../skills/storyboard/SKILL.md#pressure-and-payoff) | The assigned writer follows Story. Its frontmatter omits the two read-only story planning tools listed by Storyboard. Story links to the selection section, while the pressure and payoff pass has its own heading. | A prose-only writer can miss the pass. A suggested dramatic pattern alone cannot show that this draft delivers it. |
| [Episode anticipation](../../../skills/storyboard/references/episode-anticipation.md) and [story interest §6](../../../skills/storyboard/references/story-interest.md#6-end-a-serial-episode) | Pay the local promise, show the response, optionally raise a larger question and answer the immediate carry early. Prior endings can be noted in `storyboard.md`. | The selected question and the next opening have no shared evidence in the ordinary handoff. |
| [Synopsis handoff](../../../skills/story/synopsis-handoff.md) and [synopsis checks](../../../skills/_shared/episode-authoring/synopsis-plan.js) | Bind five answers and cost to exact passages. Map each selected beat to a stable performed event. | A reader can identify the choice correctly and still miss the detail the writer meant to pay off. The Snyder `set_up` function introduces a situation. A planted detail can occur at any turn. |
| [Scenario V2](../../../skills/storyboard/references/scenario-v2.js) and [CLI](../../../skills/storyboard/references/check-scenario.js) | Check `setups[].open/pay` against ordered narrative beats, plus detail and reinterpretation. A held reveal calls for a pair. The CLI reports these editorial defects as warnings. | A valid pair of numbers can point to unrelated events. Neither endpoint identifies which action or line delivers the clue. |
| [Sequence contract](../../../skills/storyboard/references/structure-contract.js) and [scenario continuity](../../../skills/storyboard/references/scenario-continuity.js) | `sequence.payoff` locates an answer scene. `beatCoverage` checks performed excerpts, order and shot placement. `requires` describes a causal dependency. | A scene number alone cannot establish the answer. A viewer noticing a pattern need not cause a character's decision. |
| [Template](../../../skills/storyboard/references/storyboard-html-template.html) and [Story tab](../../../skills/storyboard/references/episode-review-tabs.js) | The legacy `SB_DOC.craft.loops` view uses shot numbers. The Story tab displays the plan and prose. | Manually maintained shot numbers can drift from scenario beat numbers and stable shot IDs. A carry into another episode has no local payoff shot. |
| [Opening review](../../../server/src/opening-review.ts) and [reviewer](../../../agents/storyboard-reviewer.md) | Opening readers see only the opening. The author checks the payoff afterwards. A requested interest review already examines unanswered questions. | The opening score cannot certify the ending. The normal handoff needs a short, independent account of the payoff. |

### Reproduction on the current bundle

I ran the bundled MCP server over stdio and the local scenario CLI against a disposable two-beat fiction fixture. Its synthetic reading exercised the schema only. The audience export had two actions, “One bus fare, two riders.” and “She pays his fare and walks home.” The selected synopsis mapped them to `fare` and `gift`. I varied only `setups` with `reveal: "held"`.

| Before adding a board, `scenario_check {path, authoring:true}` | Violations | Warnings |
|---|---:|---:|
| Fare and walk, beats 1 → 2 | 0 | 0 |
| A blue key under a flowerpot opens a safe, beats 1 → 2 | 0 | 0 |
| Empty list | 0 | 1 |
| Reversed positions 2 → 1 | 0 | 1 |
| Missing beat 3 | 0 | 1 |

In a separate `storyboard_read` probe, both fare actions occupied one shot, `s0001`. With the fictitious key still in the notes, `scenarioContinuity.status` was `linked`. Removing the walk and payment from the shot produced `needs_attention` and an empty passage list for `gift`. This isolates the missing link between a declared pair and its meaning. The existing shot comparison works for an anchored action. These probes did not exercise an actual reader, a completed production or a rendered take.

## 2. Authoring rules

Write the five properties first. Before drafting prose, work backwards from the answer and the choice that makes it possible. In the writer's own words, identify the following.

1. **Setup.** What will the audience see or hear that gives them a specific expectation? Give the cue a job in the present scene.
2. **Development.** What attempt changes the likely answer, available option or price? Remove repeated clues that change nothing. A very short exchange may resolve immediately.
3. **Payoff.** Which first action or line answers that exact question? Remove the setup mentally. If the ending loses no meaning, credibility or emotional effect, reconsider the pairing.
4. **Consequence.** What does the recipient now do, or what has observably changed? The payoff itself can do this. Avoid a redundant reaction shot.
5. **Ending.** Would the episode still deliver its promise if the final tease were cut? For a serial, compare a complete stop with one concrete consequence that demands a decision. Choose the latter only when it earns the cut.

| Story | What counts as payment | Ending policy |
|---|---|---|
| Standalone, anthology, finale | A discovery, completed attempt, visible loss, consequence or changed relationship | Close the local question. A deliberate ambiguity can persist after its consequence is clear. |
| Continuing fiction | Resolve this installment's question, including any immediate debt from the previous ending | A cliffhanger is optional. It can share the moment of the payoff if the answer and new problem are distinguishable. |
| Comedy, romance, quiet drama | A changed pattern, a repeated gesture with a new meaning, an independent response | Preserve timing and silence. No compulsory threat, twist or spoken explanation. |
| Tutorial, review, factual claim | Demonstration, verifiable source, limitation and useful application as appropriate | Give the promised result here. Never delay critical information for suspense. A separate follow-up topic is optional. |
| Result first, rewind, flash-forward | The visible result sets up a question about how, why or at what cost | Use audience discovery order. Preserve the existing upfront reveal rules. |

The distinction between preparation and later resolution follows [Todd Berliner's analysis of planting and payoff](https://people.uncw.edu/berlinert/research/documents/BerlinerExpecttheExpectedStyle53.1.pdf#page=2). Treat cliffhangers as an artistic choice. In a drama experiment with 133 participants, [Wirz and colleagues](https://sonar.rero.ch/documents/319990/files/2022_Wirz_Role.pdf#page=2) found increased arousal without increased intention to continue. In two reading experiments, [Schibler, Hahn and Green](https://doi.org/10.1080/15213269.2023.2219456) found greater desire for another installment under certain comparisons. Neither measures the next-episode viewing rate for this plugin.

### Worked example for the review page

This is a hypothetical version of the two-dot example. It establishes no series canon.

| Role | What the viewer sees or hears | Synopsis beat → event → shot |
|---|---|---|
| Setup | The map shows a second blue dot. Who is it tracking? | 1 → `two-dots` → `s0001` |
| Development | He steps back. The other dot keeps coming. It moves independently. | 2 → `test-dot` → `s0003` |
| Payoff | A man with his face steps out. The second dot stops on the man's position. | 3 → `double` → `s0007` |
| Response | He lowers the map and blocks the man's path. | 4 → `block` → `s0008` |
| Optional cliffhanger | The double says, “Last time you stopped me here, the bridge fell.” A crack runs across the bridge behind them. Will he let the double through? | 5 → `crack` → `s0009` |
| Next opening | He steps aside. The double runs through and releases the jammed gate. | Next episode, 1 → `let-pass` → `s0001` |

“Who does the second dot track?” is answered. “Why are there two of him?” is still open. If the opening promised the cause of the duplication, revealing a lookalike falls short. A future episode may explore the cause. Record the immediate choice and the long mystery separately. In an independent version, end after the encounter and its consequence. A bare “to be continued” would supply no evidence for a new question.

## 3. Data model and ownership

Start with the writing and reading protocol in §2 using existing beats. For machine-readable coverage, add one **optional** `promises` object in the selected candidate's `synopsis-json`. The writer owns intent. The director binds existing events to shots. The coordinator associates reader evidence after the blind read. Derive every crosswalk on read. Leave `story-stages.json` at exactly five properties.

Proposed example, excerpted from the candidate metadata. Each quote must occur in its own synopsis beat and survive in its mapped event. A beat can contain more than the excerpt.

```json
{
  "promises": {
    "version": 1,
    "continuity": "serial",
    "main": {
      "question": "Who does the second dot track?",
      "setup": { "beat": 1, "quote": "a second blue dot" },
      "progress": [{ "beat": 2, "quote": "The other dot keeps coming" }],
      "payoff": { "beat": 3, "quote": "The second dot stops on the man's position" },
      "response": { "beat": 4, "quote": "blocks the man's path" }
    },
    "outgoing": [
      {
        "id": "bridge-choice",
        "kind": "cliffhanger",
        "question": "Will he let the double through?",
        "cue": { "beat": 5, "quote": "A crack runs across the bridge" }
      },
      {
        "id": "double-origin",
        "kind": "arc",
        "question": "Why do the two men look alike?",
        "cue": { "beat": 3, "quote": "A man with his face" }
      }
    ]
  }
}
```

| Element | Meaning and scope |
|---|---|
| `continuity` | `standalone` or `serial`. Determine from the brief and confirmed channel practice. A numbered anthology stays standalone. A serial with no outgoing cliffhanger can end quietly. |
| `main` | One governing question, setup and payoff references. Optional ordered progress and response references. If the result itself shows the consequence, reuse the payoff. Keep sequence-level questions in the existing sequences. |
| `outgoing[]` | Optional, serial only. Local ID, kind, question and cue. A cliffhanger creates an immediate obligation. An arc may progress over multiple installments. Track only deliberate promises. |
| `incoming[]` | Optional, serial only. Each item has `source: {episode, storyRevision, id}`, `action: "answer" or "advance"` and a local `evidence: {beat, quote}`. A definitive answer closes the original ID. Progress on an arc keeps its origin. |
| `scenario-json.setups[]` | Keep the current local plant pairs and beat coordinates. For a specific plant, allow `openEvent`, `payEvent` as keys inside those beats. Resolve automatically only when the beat has a single eligible performed event. If ambiguous, ask the writer to bind it. The report quotes the two actual events alongside the claimed detail and reinterpretation. |
| `promiseRead` | Optional observations in the existing synopsis `reading` and stage `decisionRead`. Inherit the parent reader ID and revision. Keep the reader's original question, answer, consequence, any next question, their verbatim evidence and doubts. Allow “could not tell”. Store comparison findings separately from the blind observations. |

Synopsis indices are 1-based within the selected revision. Scenario beat numbers, scene numbers and shot labels are independent. Join through `synopsisBeatEvents[beat-1]`, then the keyed event, then `pictureBeats[].scenarioEvents` and shot coverage. Use `scenarioEvidence` for supported adaptations. Derive display numbers from stable shot IDs in playback order. One shot may hold several ordered events. A story question can span multiple scenes and multiple model requests.

The main promise belongs to the episode. A setup pair belongs to a concrete clue. A comparable pair may share the main endpoints. Merge the displayed evidence by event key while retaining both interpretations. A plant introduced in detailed prose needs no invented synopsis beat. A long arc gets no fictitious local `pay` value. Keep `requires` for what a character must have learned or experienced.

## 4. MCP contract and review surfaces

All changes below are proposed. Use the existing tool names.

| Surface | Proposed change |
|---|---|
| `scenario_check {synopses}` | Accept optional `promises` and `reading.promiseRead` per direction. Include intent in the candidate revision only when present. Add a short table after the current prose, five answers, cost and ordered beat sheet. Preserve the plain audience packet. |
| `story_write` and `story_read` | Save the returned reviewed document with existing hashes. Report findings on drafts and dry runs. Return a derived `promiseCoverage` for the current saved text. Keep the plan-only write and dialogue edit path intact. |
| `scenario_check {path, authoring:true}` | Resolve selected synopsis anchors and local pairs against performed events. Return their keys, passages and specific warnings. Keep `throughEvent` restricted to audience text. |
| `storyboard_read` and `storyboard_check` | Add `scenarioContinuity.promiseCoverage` to the read result. Include the same actionable warnings in the check's text. Reuse the coverage resolver for writes, with pending bindings suppressed during incomplete layers. |
| `production_workflow` | Carry the optional observations in the current story or board `decisionRead`. Return a concise summary on status and completion. Use the existing expected revision and rewind behavior. Missing observations cannot yield a reviewed label. |
| `story_opening_review` | Keep existing inputs, reader count, score and revision allowance. Compare its promise with the actual payoff after the blind read. Keep ending details out of the opening packet. |
| `glossary_read` | Add three short definitions and a shared example under a story category in the read-only glossary. Explain the difference between the beat-sheet Set-Up and a planted detail. |

**Review page.** Preserve the five properties at the top of Story. Under the beat sheet show “Question · Setup · Answer · Consequence · Next episode”. Each entry opens its supporting excerpt and, once available, the matching storyboard card. Show “No cliffhanger planned” neutrally. In Storyboard, label the relevant cards and identify which missing action belongs on which shot. Preserve existing `SB_DOC.craft` data and its unrelated devices. For a new report, suppress duplicate empty-ledger notices and present conflicting historical links once. Keep existing HTML exports usable.

**Three separate judgments.** Show structural coverage (`not_recorded`, `pending`, `linked`, `needs_attention`), independent interpretation (`not_reviewed`, `supported`, `disputed`, `stale`) and media inspection (`not_viewed` unless reviewed separately). A cited passage establishes location. Only the reader can judge what it means. A planned shot cannot certify the rendered picture or sound.

**Example of an actionable result.** A storyboard can have a valid answer scene yet omit the action that connects the dot to the stranger.

| Question | Setup | Answer | Reader's account | Repair |
|---|---|---|---|---|
| Who does the dot track? | `s0001` shows two dots | `s0007` shows a lookalike | “I saw the man. I couldn't tell if he was on the map.” | Show the second dot stop as the man stops in `s0007`. Recheck that passage. |

For each `promiseRead`, keep `observations[]` as the original reader text with its role and citation. After the first account, add `comparisons[]` with the subject (`main`, a local setup index or a carry ID), observation references, the reader's assessment and reason. Keep setup indices scoped to the reviewed story revision. Check citations against the relevant visible beat, performed event or shot passage. Accept `supported` only when a current comparison explicitly supports the subject and its required endpoints resolve. An unanswered prompt, an unavailable reader or an unbound comparison cannot supply support. Preserve disputes even when every link exists. Show structural findings separately when no interpretation is available.

## 5. Handoff sequence

```mermaid
sequenceDiagram
  participant W as Writer
  participant C as Coordinator
  participant R as Independent reader
  participant D as Director
  C->>W: Brief, five-stage task and confirmed prior ending
  W->>C: Candidate prose, ordered beats and intended question
  C->>R: Audience text only
  R-->>C: First interpretation with cited action or words
  C->>R: Compare against the writer's intent after recording the read
  alt Missing cue or different answer
    C->>W: Repair the passage and repeat the affected read
  else Selected story
    W->>C: Detailed events and their stable keys
    C->>R: Performed story without author notes
    R-->>C: Answer, consequence and any open question
    C->>D: Current story revision and evidence
    D->>C: Ordered shot bindings and actual passages
    C->>R: Audience actions and lines in playback order
    R-->>C: Independent account of what survived
  end
```

Use the existing fresh reader for each stage. Start each reading without prior knowledge of the ending. Keep the existing opening-only readers independent. An inline synopsis stops at its presentation and creates no episode files. A direct storyboard request, delegated writer and unattended production use the same handoff.

Collect the reader's account before disclosing the writer's answers.

> What did you expect to find out? Which action or words first let you answer it? What did someone do differently afterwards? What, if anything, do you still want answered? Quote each cue you used. Say when there is no evidence.

When a held reveal matters, read the prefix before the reveal first and preserve that guess. Use `scenario_check {path, throughEvent}` or the audience-only board prefix, keeping simultaneous speech and action together. After the blind read, compare the setup pair with its actual endpoints. Ask what other explanation the answer rules out. For a detailed plant, give the two event excerpts and the claim only at this comparison step.

The current [board export](../../../skills/storyboard/references/check-story.js) can include authored prompts in `--sent`. Keep that export for direction checks. For the independent reading, expose ordered actions and audible words without prompt hints, future roles, private speaker identities, status labels or the answer. Use the audience-safe `--text` path where it represents the performance. Report missing visual cues and check the planned direction separately.

## 6. Resolution and repair

```pseudo
FOR each candidate in its own revision
  Locate each cited passage inside the given visible beat
  Resolve the selected beat to its performed event when detail exists
  Resolve local plant endpoints inside their own scenario beats
  Gather the actual actions and spoken spans in playback order when a board exists
  Compare the intended endpoints with the first independently observed answer
  Report missing evidence, conflicting order or a different interpretation
  Route each repair to the earliest artifact that lost the evidence
END
```

- **Order.** A local setup precedes its answer in viewing order. An upfront result can open the question of its cause. A response can share the answer. For a cliffhanger, the local resolution is already available at the cut. Distinct ordered passages in one shot suffice. Respect existing V2 `open < pay` for local pairs. A carried arc can start earlier. Exclude CTA, branding and unscheduled material as proof.
- **Local plant.** For an event outside `synopsisBeatEvents`, reuse the same picture-placement and performed-passage checks on that event key. Evaluate all requested keys once in performance order, preserving shared references. Keep these extra findings separate from the existing mandatory beat coverage. If a spoken span crosses shots, show each contributing ID.
- **Meaning.** Real but unrelated quotes can still be wrong. In the bus example the reader recovers a fare and a walk. The coordinator records a dispute against the claimed key and safe. Remove the stray pair or restore the relevant action. No keyword comparison can decide this reliably.
- **Early disclosure.** Compare the first decisive disclosure with the planned answer. Check framing, audible information, the starting picture, guide frames and the compiled request when these exist. If a reveal can already be seen, move it or change the promised question. Verify actual takes only within requested media review.
- **Repair.** Fix a false question or arbitrary ending in the synopsis, a missing cause or response in the detailed story, and missing visibility or order in the director's shots. Fix a prompt omission at the prompt stage. Recheck the changed revision and dependent evidence using the existing workflow. Preserve outstanding doubts if a repair cannot be verified.

### Between episodes

Use the channel's explicit order and confirmed prior ending. Read the existing `storyboard.md` note directly when available. Retrieve the selected prose with `story_read`. Verify the cited source with `production_workflow` status and the relevant board where available. A completed draft alone does not establish canon. Keep `storyboard.md` as a human note with references to the originating ID and event. There is no global series database.

For the next opening, match each immediate question to a concrete answer before pursuing a different problem. A recap alone cannot answer it. An arc may advance through a clue that rules out a possibility. Track its origin through subsequent installments until an answer is cited. During multi-episode planning, compare the proposed endings and openings together. Mark them provisional until selected.

Use an explicit episode slug inside the same configured channel. Never infer order from directory timestamps or a shared cast. The coordinator reads only identified prior episodes. Recheck the cited revision on resume. A changed, unavailable or disputed source makes that comparison uncertain. Preserve earlier files and review the current episode locally. A later revision of a plan cannot silently change what audiences already saw.

## 7. Findings and failure policy

The skills require the writer to make the pass, repair defects within scope and report what remains. The coordinator checks for a missing row before delivery and sends the exact omission back to its owner. If a supported answer cannot be recovered, the handoff must name the unresolved question and its last known evidence. The server checks evidence and reports gaps. Existing handoff errors still apply. Direct callers can skip the editorial pass, in which case coverage must say so.

| Proposed finding | Detection | Route |
|---|---|---|
| `promise_anchor_missing` | Quote absent from the named beat or event, missing or ambiguous event key | Writer corrects the citation or restores the action. |
| `promise_shot_missing` | No scheduled shot action or spoken span carries the event | Director restores the cue or corrects the mapping. |
| `promise_order` | Local evidence arrives in the wrong order or the sequence points to a different answer scene | Director checks the cut and first disclosure. |
| `promise_mismatch` | Reader cannot support the declared answer, cost, consequence or plant from the cited material | Coordinator records the discrepancy and returns it to the source owner. |
| `cliffhanger_unearned` | The ending defers the local answer or the next question has no causal cue | Writer closes the local promise first or removes the tease. |
| `carry_unanswered` | A confirmed immediate carry has no answer in the next opening | Writer addresses it early. A continuing arc has a different obligation. |
| `carry_source_uncertain` | Unknown order, draft-only history, unavailable source or changed revision | Show the source uncertainty. Avoid inventing history. |

Keep editorial warnings separate from validation errors. In particular, [checkSynopses](../../../skills/storyboard/references/opening-hook.js) currently withholds all handoffs for any finding. Return advice alongside the result without increasing `violations` or suppressing valid handoffs. Keep optional observations distinct from mandatory `unresolved` checks unless the existing decision read itself failed. Preserve malformed-input protection, draft saves, stale-write checks, historical reads, existing paid approvals and media access. The [owner's automation policy](../../../CLAUDE.md#guided-automation-owner-directive-2026-10-16) keeps subjective findings out of execution gates.

## 8. Implementation sequence

| Release | Scope | Exit condition |
|---|---|---|
| 1. Writing and review | Update [Story](../../../skills/story/SKILL.md), the shared handoff, [Storyboard](../../../skills/storyboard/SKILL.md), [Autoproduce](../../../skills/autoproduce/SKILL.md), [coordinator](../../../skills/_shared/production-workflow.md), [writer](../../../agents/episode-writer.md), [director](../../../agents/episode-director.md) and reviewer. Reuse current fields and the §2 table in the response. | A reader can point to the question, first answer, consequence and any transfer. The key fixture is challenged even when structural counts are zero. |
| 2. Evidence and display | Add optional annotations, a shared resolver, evidence in existing tools, the Story table, storyboard links and [glossary](../../../skills/_shared/episode-authoring/glossary.js). | Direct reads, draft writes, checks and the offline page agree on evidence, including several turns in one shot. |
| 3. Serial continuity | Add explicit incoming and outgoing references, opening comparison and stale-source reporting. | A two-episode fixture detects a missed immediate answer without mislabeling the longer arc. |

In release 1, place the checklist in the shared synopsis handoff and refer to it at each entry point. Add both supported names of `story_intensity_plan` and `story_catharsis_plan` to Story's allowed tools. Direct the writer to the existing pressure and payoff pass for story-led material. Reuse the returned suggestions when expanding the same draft. The writer still has to identify the actual evidence.

For release 2, update both the advertised [tool schemas](../../../server/src/tools.ts) and the runtime allowlist in `opening-hook.js`. Extend the [story tools](../../../server/src/episode-authoring-tools.ts), [story document writer](../../../skills/storyboard/references/revise-story-documents.js), [board result parser](../../../server/src/storyboard.ts) and [decision read schema](../../../server/src/production-workflow.ts) together. The CLI result parser currently projects a fixed set of keys. Preserve the new report in that projection. Include the optional plan in the synopsis digest only when supplied. Keep the exact old hash inputs otherwise. Reuse the existing revision chain for scenario edits and shot direction.

Compute the report once from source documents and ordered placements. Feed [episode authoring](../../../skills/_shared/episode-authoring/index.js) and the [offline exporter](../../../skills/storyboard/references/storyboard-html.js) the same projection. Escape excerpts as text. Keep author metadata out of model inputs. Optional review changes must not create a new take or trigger external calls. Update the shipped bundle with any server source change.

## 9. Acceptance tests

| Case | Expected evidence |
|---|---|
| Correct fare pair vs. fictitious key pair | Both may have valid positions. A missing claimed quote is detectable automatically. With real but irrelevant quotes the comparison is disputed or unreviewed. Neither can earn unsupported semantic credit. |
| One shot, two turns | Ordered action passages link. Deleting the second passage identifies `gift` and the affected shot. No extra cut is requested. |
| Several events in a detailed beat | An ambiguous plant needs explicit keys. A valid key from the wrong beat fails to provide evidence. |
| Upfront result and rewind | The cause is paid later. A repeated result alone cannot close the question of how. |
| Gentle independent ending and factual demo | An enacted response or a usable result closes the question. No cliffhanger warning. |
| Two-dot serial | The duplicate answers identity. Cutting before the reveal fails the local promise. The bridge choice is answered next. The origin can advance later. |
| Changed source, edit or translation | A reworded line, lost listener, inverted action, reused quote or changed revision cannot inherit unsupported evidence. Preserve the existing adaptation comparison. |
| Legacy board and missing optional record | Existing workflow status, hashes, playback and craft notes survive. No automatic conversion. |
| Blindness and tool parity | No future question, private role or intent leaks into audience text or opening packets. Candidate isolation, CLI, bundled MCP, draft save and exported HTML agree. |

Add cases to each affected module's existing tests. Use synthetic fixtures for structure. For meaning, collect blind first accounts for matched correct and defective drafts, record disagreements and show the excerpts. Compare false alarms on complete endings, missed clues and ignored carries. These observations measure editorial detection only. Run `cd server && npm run check` and `node skills/platform-guide/references/skill-lint.js` from their respective roots before shipping.

## 10. Decisions that need a person

Use an explicit user ending, established series continuity and approved facts. If two authoritative endings conflict and choosing one would change the requested story, show the conflicting passages and ask which controls. Continue independent local checks. Ordinary placement, quote repair and a choice to end quietly require no extra approval. A policy that blocks production on subjective quality would be a separate owner decision.
