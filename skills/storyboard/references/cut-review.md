# What would the audience lose?

Use this pass on fiction and adaptations, including an inline idea, a chat-only shot
breakdown, a request to show six stages, a rewrite, an existing sequence and a retake.
Keep the response within the requested scope. Rehearse before showing a draft. Verify
the recorded board review before spending on shot images or video. Keep notes out of
audience exports and generation prompts. Chat-only pitches write no episode files or
workflow records, but any chat-only shot proposal still measures actual dialogue timing
and checks route limits with `node "$CLAUDE_PLUGIN_ROOT/skills/storyboard/references/plan-shot-runs.js"`
instead of splitting one shot per prop/reaction/speaker/bystander or guessing shot counts
from average clip lengths. Preserve a reverse that shows the consequence, an
isolated clue and its return when testing joins. Still ask what the audience would
lose by removing a shot. Keep the author's reasons out of the blind read.

## Contents

- [Start with the change](#start-with-the-change)
- [Rehearse both versions](#rehearse-both-versions)
- [Independent read](#independent-read)
- [Lists to freeze first](#lists-to-freeze-first)
- [Record the decision](#record-the-decision)

## Start with the change

Before even an inline pitch, compare three endings with the same context. Stop on the previous payoff, enter at the first new consequence, then try the full proposal. Ask what new choice, expectation, relationship, cost, control, setup or feeling would be lost. A different address and another apology can repeat an acceptance the audience already saw. A former opponent suddenly setting the wedding date can take the decision away from the couple. Keep their silent glance if it is the first evidence that neither was consulted. Remove anything whose only purpose is to fill time.

For a file-free check pipe JSON to `node skills/storyboard/references/compare-ending.js`. Use `previous` for the last performed unit (omit at the opening), `rows` for the proposal and `comparison` as below. Each unit has `id` and `cues: [{quote}]`. Use only heard words or visible actions. The reader supplies the meaning. An unchanged ending calls for a shorter version even when the words differ. A missing clue calls for restoration. A retained quote alone cannot prove comprehension.

1. Read the previous ending. What does the audience already know? Who still lacks
   that information? What does someone stand to lose **now**?
2. Name the choice and the first event it causes. If removing this entire sequence
   leaves the next choice, relationship and audience expectation intact, drop
   it or fold it into a neighbour that asks the same question. Keep a necessary change
   of place legible.
3. Rehearse the shortest version that still makes that choice believable. Enter
   on the first consequential word or action. Let one gesture or line carry
   several of goal, attempt, discovery, judgment, choice and consequence. Map the
   six functions afterwards. Never invent an errand, a courtesy, an explanatory
   exchange or a reaction to occupy an empty stage.
4. At each line, action, insert and pause, try the next moment immediately.
   What specific inference, feeling, spatial fact or future payoff is lost?
   Try letting the listener react **during** the line. Check that a reaction which
   changes the decision still wins the frame there. A second account of a visible fact earns its place when it changes
   who knows, the cost, the meaning or the decision. Preserve a revealing lie,
   a change in trust and a silence in which a person makes up their mind.
5. Stop at the first readable consequence. Where an open threat carries into
   a reversal, test moving the reversal forward. A reassuring exchange can
   discharge the very tension the next entrance needs. A quiet resolution can
   be the point. Keep it when that is the promised emotional payoff.

Respect the user's latest cuts across revisions. Write them back to the source
used for the next sequence. Reconcile the changed performance with the board and
selected edit. Do not restore a removed exchange from an older outline. Protect
locked lines and takes. Report any conflict before changing locked material.

## Rehearse both versions

- A witness recognises a childhood mark and embraces the visitor. Try cutting
  straight to the confession. Remove an observer's question about their friendship
  if the embrace already answers it. Keep the mark when it proves identity.
- One guest belittles a job. The next guest recognises the worker. Try keeping
  the insult, its effect and the recognition in contact. Serving tea, discussing
  seating and reassuring the family can bury the reversal. A listener's silent
  flinch may carry its entire cost.
- Two arrows strike a shield. If the second proves that the protection renews,
  show what changes. Repeating the impact solely to fill a model minimum adds
  no evidence. Check the actual retained frames and native sound at normal speed.

## Independent read

Give a fresh reader only the performed actions, sounds and words in viewing
order, including the join with the previous sequence. Before revealing the plan,
record where their expectation changed, the first moment they knew the answer,
any stretch they would cut or merge, and any deliberate hold they would protect.
Then map the account to the source IDs. Challenge even unflagged passages.

For a directed board, commission this read after the [mechanical checks and the camera review](../../_shared/production-workflow.md#commission-a-review-once-the-board-can-pass-it),
on the cut you mean to keep. A story read has no camera stage to wait for. The blind packet holds audience text alone. Keep the
synopsis, scenario, raw board, workflow status and camera verdict out of it.
The writer or director repairs the source, then a fresh reader checks the revision.
Never submit the author's intended emotion as the reader's observation.
Never carry a saved read over to a changed board by editing its revision,
reader ID or quotes.

## Lists to freeze first

On a story read the reader writes these before seeing a plan, a sequence or an
event key. An empty list is a normal answer. Never fill one to look thorough.
Leave out the closing call to action. For a chat-only draft ask yourself the same
questions before showing it.

1. **Waits.** List each specific thing you wanted to find out or feared. Quote the
   line or action where the wait began and the one where it stopped. Leave out a
   question that hums under the whole episode.
2. **New aims.** After each answer, watch for anyone who sets out to do something
   new, even if you enjoyed it. A gift in return, an explanation and a second errand
   count. Letting the answer sink in does not. Quote the first and last line, then say
   what stood in the way and what the person had to choose or give up. Write `nothing`
   when nothing did.
3. **Cuts.** Quote the first and last line of each passage you would take out without
   losing a laugh, a feeling or something a later moment needs. Say in your own words
   what survives the cut.
4. **Idle obstacles.** Take out each refusal, failure or obstacle on its own and keep
   everything around it. List those whose removal changes nobody's next choice,
   method, cost or relationship. Leave out one that earns a laugh.
5. **Crowded facts.** List the places where new facts arrive so close together that you
   would lose one the story needs later. Quote where that fact was shown and where the
   story needs it. Leave out anything the story never showed.

Return the lists beside `decisionRead`, which has no field for them. On a tracked
episode the coordinator saves these with `record_concerns` at authoringStage `story`,
verdict `unclear`, in the reader's words, at the event where the passage starts:

- each new aim where nothing stood in the way and nothing was given up, unless it
  answers a wait from the first list
- each idle obstacle
- each fact lost in a crowd

Send the cuts to the writer beside them as notes, since a taste for a shorter
version is no reason to stop a story. Save one concern per passage even when several
lists name it. Add none for a passage that already has an open one. The writer
repairs them all in one pass or gives a reason to keep a passage. The fresh reader
of that version freezes the same lists, then sees the open concerns with the
writer's reasons and closes each one as in step 5 below. Quote the passage, what
replaced it or, after a deletion, the line before the gap. The [two repair
rounds](../../_shared/production-workflow.md#commission-a-review-once-the-board-can-pass-it) for
the story read cover this too. What is still open then goes to the owner. When the
owner keeps it, the last reader closes it as `intentional` with the owner's reason,
without another read. The items name lines and actions, so moving a sequence
boundary clears none of them.

An episode whose story was approved before this read existed keeps that approval. On its
board give the owner what these questions turn up as a note with the seconds it takes.
Sets and stills exist by then, so the owner decides. The board's own cut review below
stays as it is.

## Read the transitions

During a fresh fiction or adaptation read, stop the audience prefix before each consequential change. Hide the outline, intended meaning and later outcome. Ask what each person expects and what they might do next. Preserve that first answer before showing the response. A reader can predict the request and still have no reason to expect acceptance. Ask again when the first person gives way to a group, a completed goal gives way to a different errand, or a scarce resource becomes available again.

Compare the last observable state with the next opening. Which action did the viewer have to invent? Check changes inside a single action as well as across cuts. Rehearse the shorter version and ask what it conceals about elapsed time, physical opportunity or who could hear. Let an intentional mystery stand when the reader can follow the immediate action. An unexpected choice can be convincing. Do not demand an extra line or shot to confirm a natural inference.

On a tracked episode, the host follows these steps for each new full story and storyboard reading.

1. **Map the frozen read.** After the audience pass call `production_workflow` with `action: "status"`, the episode and `authoringStage: "story"` or `"storyboard"`. Keep this full response out of the blind packet. The returned `transitionPacket` gives the current revision, units and adjacent pairs. The story pairs consecutive actions across dialogue. The board pairs consecutive retained narrative shots in playback order. Use `contextOnly` opening and ending notes to locate a concern, then verify what survives. Only `quotes` are eligible evidence.
2. **Preserve objections first.** For a missing cause or unclear result, including concerns outside the writer's decision list, call `production_workflow` with `action: "record_concerns"`, episode, authoringStage, expectedRevision and a concernRead like the example below. Use any current unit ID, including a dialogue event or the shot containing a disputed gesture. The host supplies the actual reader ID. The tool records the supplied identity and cannot authenticate independent judgment. Keep the independent objection verbatim. Never discard it to match the length of knowledge or understanding.
3. **Review each pair.** For `complete`, fill `decisionRead.transitions` in packet order. Copy one complete current quote for each endpoint. For an intervening spoken cue use `bridgeQuote` from a unit in `between`. Use `prediction` for the frozen expectation at a risky change. Explain the observation supporting the next action or why an ellipsis is legible. Use `linked` or `ellipsis` for resolved transitions. The tool checks order and exact evidence. The independent reader judges the inference.
4. **Handle a hold.** A transition marked `missing` or `unclear` needs the two IDs and the original reason even when no supporting quote exists. A completion carrying these findings records them automatically. Both reporting paths return `transitionStatus: "needs_revision"` and reopen the affected handoff. Inspect `openConcerns` and `transitionIssues` in status. Do not advance on a recorded objection.
5. **Close each open concern for this stage.** Have a fresh reader check the current evidence and supply `decisionRead.resolutions` on completion. Give the issue ID, a current unit ID, one complete quote, a reason and a verdict. Use `repaired` after a revision, `intentional` for a defensible omission or `rebutted` for an objection contradicted by the evidence. A replacement or adjacent unit can provide evidence after a merge. The workflow keeps the original finding and the resolving reader and revision across rewinds. Reuse a prior validated handoff without resubmitting its read. Existing legacy reviews, evidence stories and scoped shot renewals keep their own procedures.

Example concernRead and corresponding transition after repair, shown separately from the full handoff:

```json
{"readerId":"reader-4","findings":[{"at":"counter","verdict":"unclear","reason":"When did she agree to take everyone's orders?"}]}
```

```json
{"from":"bell","to":"counter","fromQuote":"The cook rings the bell.","toQuote":"She nods and takes the next ticket.","prediction":"She might finish her break first.","verdict":"linked","reason":"Her nod answers the cook and she takes responsibility for the queue."}
```

## Review one revised shot

For a single shot in a previously approved sequence on a tracked structure-v2
board, read the changed performance and both joins independently. Use
`production_workflow` with `action: "review_shot"`, the current `boardRevision`
as `expectedRevision` and `shotRead` containing `readerId`, `id`, `quote`, `change`,
`loss` and `verdict`. Only a supported `keep` passes. Check the source events,
speaker, delivery, timing and viewer intent before recording it. A changed board
requires another read. The result covers that shot alone. First approvals,
a shot added while the approved story is being edited, episode pacing reviews, batches and full handoffs still use the procedure below.

For a cycle board, patch the approved shot with `storyboard_apply` so the workflow can save the original. If an older approval lacks this snapshot, set `shotRead.previousBoard` to the episode-relative path of a JavaScript backup containing the approved shot. Restoring that shot alone must reproduce the approved board revision. Check both joins, the cycle duration and the current shot staging. If other shots or the story changed, use the full handoff.

If a cycle retake changes a quoted cue, read the current storyboard transition
packet. Send the affected incoming or outgoing rows in `shotRead.transitions`.
Use each adjacent pair once. A `missing` or `unclear` verdict reopens the
handoff. On the same retake, address every open ID in `shotRead.resolutions`
with the same evidence required for the full read. A repaired link needs a
new revision. Changes outside that shot still require the full handoff.

For an independently rendered shot, pass the same `shotId` to
`location_manage` action `animatic` and `scene_camera_review` actions
`prepare` and `record`. Inspect the neighboring setups and the new staging
sheet. The full scene can still show a pending review. The camera approval
does not renew the cut. The shot still needs `review_shot` with both joins
read and every open concern answered.

## Record the decision

1. In the manuscript, inspect `story_read.cutReview.events` and its findings.
   A repeated line can be a callback. Check what changes for its listener.
   Fix the story before breaking it into shots. Keep the existing story read.
2. Save the [sequence plan](storyboard-design.md#direct-every-board-as-episode--sequences--scenes--shots)
   with the directed board. One shot can carry all six functions. Use
   `node skills/storyboard/references/check-story.js <storyboard-directory> --text --cuts`
   for the independent read. The command includes surviving words and actions.
   The coordinator adds `--before-event=KEY` for each decision and passes only
   the resulting text to the reader. Simultaneous actions stay with the decision.
   A visible state with unspecified order cannot establish that one cue preceded
   another. Check the native cut when timing matters. Keep private identities
   out of a blind packet. Use the existing prefix reads for knowledge checks.
3. After that read, use `storyboard_read.sequenceReview.cutReview.groups` to map each
   observation to the shot IDs in viewing order. Inspect `sequenceReview.findings`
   for repeated cues, long exchanges, copied dialogue, uncited shots and late
   discoveries. These warnings invite a second look. They never order a cut.
4. For a tracked board include `decisionRead.cutReview` with the existing
   `production_workflow` storyboard completion and its current `expectedRevision`.
   Give each narrative sequence its stakes, a specific shorter alternative and
   what moving the reveal forward would cost. Quote a retained line or visible
   cue for each shot. Identify what changes and what the shorter cut loses.
   For example, a single silent shot could earn its place like this.

```json
[
  {
    "sequence": "q2",
    "comparison": {
      "previous": "The bus pulls up.",
      "before": "She has the only fare.",
      "after": "She gives up her own ride.",
      "axis": "choice",
      "firstChange": {"id":"s0007","quote":"She puts her last coin in his palm."},
      "verdict": "keep"
    },
    "understanding": [
      {"before":"giveCoin","quotes":["He turns his empty pockets out."],
       "inference":"He cannot pay his fare.","verdict":"clear"}
    ],
    "stakes": "The child will miss the last bus unless somebody gives up a ride.",
    "shorterVersion": "Start on the child boarding alone.",
    "earlierRevealCost": "We would know who rides before seeing her decide.",
    "shots": [
      {
        "id": "s0007",
        "quote": "She puts her last coin in his palm.",
        "change": "The child can board and she must walk.",
        "loss": "His ride would look free and her sacrifice would disappear.",
        "verdict": "keep"
      }
    ]
  }
]
```

For each `mustUnderstand` item stop the audience-only prefix before the decision. Record what the reader actually inferred and quote the supporting cues in order. Mark `missing` or `unclear` and repair the scene if the reader needed author knowledge. For `withholdUntil` supply matching `reveals` entries with event, quote and verdict (`held`, `leaked` or `unclear`). Omit `comparison.previous` only at the opening. V1 uses `cycle` and the original shot review. It requires no conversion.

Use `cut`, `merge` or `unclear` for unresolved passages. If the shorter version
works better, revise the source and review the new performance. Completion
requires a resolved read of the surviving shots. Never replace an objection
with `keep` just to proceed.

Read `production_workflow` status. When `authoringStatus.cutReview` is
`required` and `tracked` is false, use `action: "review_cuts"` with
`expectedRevision` equal to `authoringStatus.boardRevision` and
`legacyCutRead: {readerId, cutReview}`. This preserves the older workflow.
Reuse a `recorded` review for that revision. Changing the plan or losing a
cue invalidates the read. Existing timing and knowledge checks still apply.
Follow the channel's duration rules and any narrower cut the user requested.
When a sequence is too short, [develop a consequence it already has](story-pacing.md#time-each-sequence).
