# What would the audience lose?

Use this pass on fiction and adaptations, including an inline idea, a request to show
six stages, a rewrite, an existing cycle and a retake. Keep the response within the
requested scope. Rehearse before showing a draft. Verify the recorded board review
before spending on shot images or video. Keep notes out of audience exports and
generation prompts. Chat-only pitches need no files or workflow calls.

## Contents

- [Start with the change](#start-with-the-change)
- [Rehearse both versions](#rehearse-both-versions)
- [Independent read](#independent-read)
- [Record the decision](#record-the-decision)

## Start with the change

1. Read the previous ending. What does the audience already know? Who still lacks
   that information? What does someone stand to lose **now**?
2. Name the choice and the first event it causes. If removing this entire cycle
   leaves the next choice, relationship and audience expectation intact, combine
   it with its neighbour or drop it. Keep a necessary change of place legible.
3. Rehearse the shortest version that still makes that choice believable. Enter
   on the first consequential word or action. Let one gesture or line carry
   several of goal, attempt, discovery, judgment, choice and consequence. Map the
   six functions afterwards. Never invent an errand, a courtesy, an explanatory
   exchange or a reaction to occupy an empty stage.
4. At each line, action, insert and pause, try the next moment immediately.
   What specific inference, feeling, spatial fact or future payoff is lost?
   Try letting the listener react **during** the line or keeping both actors in
   one view. A second account of a visible fact earns its place when it changes
   who knows, the cost, the meaning or the decision. Preserve a revealing lie,
   a change in trust and a silence in which a person makes up their mind.
5. Stop at the first readable consequence. Where an open threat carries into
   a reversal, test moving the reversal forward. A reassuring exchange can
   discharge the very tension the next entrance needs. A quiet resolution can
   be the point. Keep it when that is the promised emotional payoff.

Respect the user's latest cuts across revisions. Write them back to the source
used for the next cycle. Reconcile the changed performance with the board and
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
order, including the join with the previous cycle. Before revealing the plan,
record where their expectation changed, the first moment they knew the answer,
any stretch they would cut or merge, and any deliberate hold they would protect.
Then map the account to the source IDs. Challenge even unflagged passages.
The writer or director repairs the source, then a fresh reader checks the revision.
Never submit the author's intended emotion as the reader's observation.

## Record the decision

1. In the manuscript, inspect `story_read.cutReview.events` and its findings.
   A repeated line can be a callback. Check what changes for its listener.
   Fix the story before breaking it into shots. Keep the existing story read.
2. Save the [cycle plan](storyboard-design.md#direct-every-board-as-episode--cycles--shots)
   with the directed board. One shot can carry all six functions. Use
   `node skills/storyboard/references/check-story.js <storyboard-directory> --text --cuts`
   for the independent read. The command includes surviving words and actions.
   A visible state with unspecified order cannot establish that one cue preceded
   another. Check the native cut when timing matters. Keep private identities
   out of a blind packet. Use the existing prefix reads for knowledge checks.
3. After that read, use `storyboard_read.storyCycles.cutReview.groups` to map each
   observation to the shot IDs in viewing order. Inspect `storyCycles.findings`
   for repeated cues, long exchanges, copied dialogue, uncited shots and late
   discoveries. These warnings invite a second look. They never order a cut.
4. For a tracked board include `decisionRead.cutReview` with the existing
   `production_workflow` storyboard completion and its current `expectedRevision`.
   Give each narrative cycle its stakes, a specific shorter alternative and
   what moving the reveal forward would cost. Quote a retained line or visible
   cue for each shot. Identify what changes and what the shorter cut loses.
   For example, a single silent shot could earn its place like this.

```json
[
  {
    "cycle": "C02",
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
When a cycle is too short, try joining the next causal turn before adding time.
