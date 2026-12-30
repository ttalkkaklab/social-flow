# Deliver the synopsis and its beats

For each new or revised candidate, show the user the prose, the five evidence-backed answers and the beat sheet in that order. Use this handoff for chat, saved episodes, a direct storyboard and unattended writing. The coordinator presents the same result the writer checked, including when a longer assignment continues. Each candidate gets its own handoff. When delivering candidates one at a time, check each direction separately. A multi-candidate request releases its presentations once all submitted directions have passed.

## Plan before drafting

Answer all five questions below for each candidate in the story language. Give the protagonist a specific situation, action and consequence. For an episode, read `story_read`, then call `story_write` with **only** the plan and revision guards:

```json
{
  "episode": "/path/to/episode",
  "expectedStoryboardSha256": null,
  "expectedStoryStagesSha256": null,
  "storyStages": {
    "lack": "The courier has one fare left and no one to call for a lift.",
    "goal": "She wants to catch the last bus home.",
    "obstacle": "A child ahead of her has lost his fare. The driver closes the till.",
    "choice": "She pays for his seat and gives up her own ride.",
    "change": "The child rides home. She ties her shoes and starts walking."
  }
}
```

Use null only for a missing file. Read back the plan and pass its `storyStagesSha256` as `expectedStoryStagesSha256` on prose writes. Keep `storyboard/story-stages.json` as the episode plan. For inline work, check `scenario_check {storyStages}` for each direction before drafting its prose. When several directions are under consideration, keep each plan with its candidate and save the selected plan before saving its episode prose. Run the independent reading on the audience text after drafting and keep the writer's plan out of the reader's packet.

## Track the episode question

For every new or substantially changed candidate, start after the five properties and before prose. Ask what the viewer will want to know. Work backwards from the first observable answer and the recipient's next choice to a setup that also matters in its own scene. Remove that clue mentally. What does the ending lose? A result shown first can set up its cause, cost or limit. A demonstration pays a factual claim with evidence and application. A quiet reaction can complete a choice. Keep an independent episode complete.

After writing, put `promises` on the candidate passed to `scenario_check`. Its `main` cites exact excerpts of the visible 1-based synopsis beats. Give each meaningful development its own beat. Use `response` if the consequence needs a separate citation. The same beat or shot can carry the payoff and response. The two-beat fare example uses this record.

```json
{
  "version": 1,
  "continuity": "standalone",
  "main": {
    "question": "Who gets to ride?",
    "setup": {"beat": 1, "quote": "One bus fare"},
    "payoff": {"beat": 2, "quote": "she pays his"},
    "response": {"beat": 2, "quote": "walks home"}
  }
}
```

Optional `main.progress` holds ordered citations between setup and payoff. In the detailed story preserve each excerpt in its mapped event. For a local `scenario-json.setups[]` pair, add `openEvent` and `payEvent` with the actual event keys inside the two scenario beats. A single keyed event is resolved automatically. Keep ordinary causal prerequisites separate. A premise, intended meaning or pattern catalog entry cannot provide a missing action.

**Serials.** Use `continuity:"serial"` only for explicit serials. Read the preceding confirmed ending, the existing storyboard note and its `story_read.promiseCoverage`. Verify the selected `production_workflow` status. Supply `previous:{episode,storyRevision}` with the sibling episode slug and its completed story revision. Omit it at the premiere. Do not infer order from dates or a shared cast. If history is uncertain, report it. An inline read has no project files and cannot verify prior sources.

- Resolve this episode's own question first. For a closing consequence that demands action, add `outgoing:[{id:"bridge",kind:"cliffhanger",question:"Will she cross?",cue:{beat:5,quote:"The bridge cracks"}}]`. Cite the final beat. A separate long question uses `kind:"arc"` and can open earlier. Omit outgoing questions for a complete ending.
- At the next opening cite the actual answer in `incoming:[{source:{episode,storyRevision,id:"bridge"},action:"answer",evidence:{beat:1,quote:"She takes the ferry"}}]`. Name the original episode and ID for an arc. It can `advance` with real evidence until answered. Record references in the episode note. Preserve prior episodes.

**Independent evidence.** On the existing fresh read for each stage, ask which cue raised a question, which passage answered it, what changed and which questions remain. Keep the first account unchanged. Do this before disclosing the plan or previous intended answers. Then ask that reader to compare each subject in `promiseCoverage` against the performed material. Store the account and comparisons in `reading.promiseRead` for the synopsis and `decisionRead.promiseRead` for story and board. The parent supplies the actual reader ID and revision. Copy each endpoint's `role` and `at` after the read. The latter is a beat number as a string, event key or shot ID. Use the reader's own observation and verbatim evidence. The same fare story gives the following observations.

```json
{
  "observations": [
    {"at":"1","role":"setup","quote":"One bus fare","text":"Only one of the two can ride."},
    {"at":"2","role":"payoff","quote":"she pays his","text":"She gives the child the ride."},
    {"at":"2","role":"response","quote":"walks home","text":"She gives up her own seat."}
  ],
  "comparisons": [
    {"subject":"main","observations":[1,2,3],"assessment":"supported","reason":"Her walk shows who gave up the fare."}
  ]
}
```

Use the report's exact subject IDs and 1-based observation indices. A `disputed` comparison can have an empty index list when evidence is absent. Describe the doubt. Check every local plant separately. Never infer reader agreement from a valid link. For a scoped edit, revisit the affected pair, timing and consequence. Repair a missing cue at the first affected stage and repeat the independent read on the new revision. Report unresolved, stale and unreviewed subjects. Preserve existing mandatory decision findings in `unresolved`. Never send this table to an opening reader or a media model. Return the setup and payoff section after the beat sheet and state what the reader could recover.

## Write what the reader can recover

| Stage | Question the prose must answer |
| --- | --- |
| Lack | What does this person lack? Which opening action shows what it costs them now? |
| Goal | What concrete outcome do they pursue, how will we recognize it, and what is at stake? Distinguish what they want from what they need when those differ. |
| Obstacle | Which attempt meets a result they did not expect? How does it narrow the next option or increase its price? |
| Choice | What two courses remain open, what does each cost, and what does the protagonist actually do? |
| Change | What changes because of that action? Compare the ending with the opening using something the audience can see or hear. |

Include [the deciding character’s evidence](../storyboard/references/story-knowledge.md) in the blind read. Return `reading.knowledge` for the synopsis and `decisionRead.knowledge` for each later performance.

Start with the last choice and work back to the action that made it difficult. Test a pivotal scene by removing the decision. If the same ending follows, rewrite the cause or the consequence. A loss, a changed relationship, or another person acting on a steadfast character's conviction can pay the choice. In factual work use the question, demonstrable goal, constraint, choice of test with its limitation, and observed result. Keep sourced decisions distinct from invented motives.

Break the prose into turns in viewing order. At each turn, name what the audience expected and what the performed event changes. Repeated gestures can serve different functions; say what each repetition changes. A scene can carry several turns. One action can carry several stages. Keep story causality distinct from the order in which the audience discovers it. A short can open on the outcome and pay off its cause at the end.

## Check and show each candidate

1. Send `scenario_check {synopses:[{direction,text,primaryHookType,storyStages,displayLanguage,beatModel,beats,promises}]}` with the selected hook factors when applicable. Use prose alone in `text`. Write the answers and beat names in the user's requested language; the story itself keeps its episode language. For Korean presentation use `displayLanguage:"ko"`. Each beat has `{name,functions,quote,turn}`. Quote consecutive visible text from that passage. Excerpts appear in viewing order. `compact` needs opening_image, catalyst, finale and final_image in order and accepts other fitting functions. Several functions can share one passage. Keep the initial condition and the changed result on distinct beats, even in a single shot. For a full Snyder sheet choose `snyder15` and give each of the fifteen functions its own turn and source passage in the [catalog order](../_shared/episode-authoring/beat-functions.json). Use the full sheet when requested or when a longer film benefits from its act structure. Derive scene lengths from performance.
2. The initial result gives `reviewPackets[direction]` and a pending reading. Give a fresh reader **only its audienceText** in viewing order and the five questions above. Pause before the decisive action to ask what each character knows. Then give the rest of the prose. Ask that reader to identify the episode question, first answer, consequences and any new question in their own words before disclosing the plan. Ask for a separate answer and a concrete verbatim quote per stage, the words or action that establish the cost, and anything the reader could not reconstruct. The reader identifies the alternatives and their prices in the choice answer. The coordinator associates each quote with its 1-based beat, attaches the real reader ID and packet revision, and sends the same candidate with `reading:{readerId,revision,stages:{lack,goal,obstacle,choice,change},cost,knowledge:{actor,stance,beat,quote,access,unknown},unresolved,promiseRead}`. Each stage is `{answer,beat,quote}`. When the candidate is saved as JSON, add the reading to that file and pass its path as `synopsesPath`. The cost is a quote. Only the reader can resolve a missing cause after a rewrite. After the blind answers, show the reader the beat sheet. Ask which performed event supports each stated function and change, including every turn in a full sheet. Record any unsupported turn in `unresolved` and rework it. Repeat the reading on changed prose or beats.
3. Resolve all findings. Run the existing reality and opening reviews. Give the opening review just its usual prose, hook, factors and cues. After any rewrite, check the final candidate again. **Show the complete returned `handoffs[direction].presentation` in the user-facing response.** Append the opening disposition and outstanding factual findings. For an episode, save that handoff's `document` as the content of `synopsis.md` using `story_write` and read back `story_read.synopsisPresentation`. This document stores the prose and its evidence once. A draft with missing evidence can be saved and resumed. Report the missing evidence if the user requests that draft.
4. Expand the selected handoff. Place its `revision` in `scenario-json.synopsisRevision`; for a synopsis saved earlier, `story_read.synopsisRevision` gives it. Put one distinct, stable performed event key for each synopsis beat, in viewing order, in `synopsisBeatEvents`. Multiple events can occur inside a scene. Preserve a concrete action phrase from each selected beat in its performed event. Carry each of the five stage excerpts into its mapped performed event and keep the cost excerpt in the event for that price. When a performed event and a synopsis passage do not contain one another, give `synopsisBeatAnchors` as a parallel array of verbatim source excerpts shared by the corresponding events. The detailed story can expand around these anchors. Write the actual action or line into the event. Give the decisive choice a `requires` link to its motivating evidence when they occupy different beats. Keep the hook, selected direction and hook factors. Check the file with `scenario_check {path,authoring:true}`.
5. At each handoff give a fresh reader successive audience passages from `check-scenario.js scenario.md --text --through=N` or `check-story.js storyboard/ --text --through=N`. Stop before a risky decision, record the evidence available to each person, then release the response. This applies with or without a pacing plan. Finish the audience read before showing any notes. Compare the saved account with `check-story.js storyboard/ --sent` afterwards. Prompt wording and private character IDs in the latter can disclose the answer. On a motion graphic, trace the visible changes in its ordered graphic beats. For supplied footage, describe the action in the recorded clip. Ask for a retelling (who wants what, what other course was open, what was sacrificed, what changed), an exact performed quote per turn, the quoted cost and any unresolved findings. Map the reader's evidence back to beat order after the read. Compare the blind retelling with the selected synopsis. Check who made the decision, what option they gave up and what it cost. If the draft has substituted a different loss or character, return it for repair even if all quoted passages exist. When the board translates or adapts an action, first preserve the blind retelling. Then show the reader the `sourceAction` and performed `passages[0]` pairs from `storyboard_read.scenarioContinuity.beatCoverage`. Obtain one `decisionRead.adaptations` entry for each such pair: `{key,sourceQuote,shotQuote,equivalent,reason}`. Quote both fields in full, and explain whether the same person does the same thing and pays the same price. A different sacrifice is an unresolved mismatch. Repair the shot and have its new revision read. Quote the price on the choice or cost turn. Call `production_workflow {episode,action:"complete",authoringStage,expectedRevision,decisionRead:{revision,readerId,retelling,beatQuotes,cost,knowledge,pacingRead,transitions,unresolved,promiseRead}}` against that stage's current revision (`pacingRead` when the story has a pacing plan, `transitions` for fiction and adaptations), [from its file](../_shared/production-workflow.md#episode-authoring-handoffs) when the record is saved. Preserve the actual reader ID. Repair the source when the reader cannot recover a turn. Reuse a completed handoff only while its revision is current.

For example, a character can borrow a bank card to fill an order of thirty lunches only if she gives up the business name. She returns the card and offers to deliver ten lunches under her own name. A final shot of her paying for the next order with her own card shows what she gained and the smaller first order establishes what it cost. A cut directly from the offer to a successful business drops the choice.

## What changes at each Snyder beat?

Use these questions to place the turns of a full sheet. Write what this audience sees or hears at each turn. The fifteenth turn can occur in the same location as the first.

| Beat | Question for the writer |
|---|---|
| Opening Image | What image shows the starting condition the ending will revisit? |
| Theme Stated | Which line or action raises the question the protagonist will have to answer? |
| Set-Up | What does the protagonist do now, who depends on it, and what is missing? |
| Catalyst | Which event makes the old arrangement untenable? |
| Debate | Which competing responses does the protagonist seriously consider? |
| Break into Two | What action commits them to the new situation? |
| B Story | Which relationship or parallel pursuit tests what they believe? |
| Fun and Games | Which attempts deliver the experience promised by the premise? |
| Midpoint | Which apparent victory, defeat or discovery changes the stakes? |
| Bad Guys Close In | How do the consequences of earlier attempts narrow their options? |
| All Is Lost | What concrete loss makes their existing plan untenable? |
| Dark Night of the Soul | What do they come to understand while living with that loss? |
| Break into Three | Which insight from the two strands lets them try a new course? |
| Finale | How do they act on that insight under pressure, and what price do they pay? |
| Final Image | What can the audience now see that the opening image could not show? |
