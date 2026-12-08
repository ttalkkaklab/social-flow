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

## Write what the reader can recover

| Stage | Question the prose must answer |
| --- | --- |
| Lack | What does this person lack? Which opening action shows what it costs them now? |
| Goal | What concrete outcome do they pursue, how will we recognize it, and what is at stake? Distinguish what they want from what they need when those differ. |
| Obstacle | Which attempt meets a result they did not expect? How does it narrow the next option or increase its price? |
| Choice | What two courses remain open, what does each cost, and what does the protagonist actually do? |
| Change | What changes because of that action? Compare the ending with the opening using something the audience can see or hear. |

Start with the last choice and work back to the action that made it difficult. Test a pivotal scene by removing the decision. If the same ending follows, rewrite the cause or the consequence. A loss, a changed relationship, or another person acting on a steadfast character's conviction can pay the choice. In factual work use the question, demonstrable goal, constraint, choice of test with its limitation, and observed result. Keep sourced decisions distinct from invented motives.

Break the prose into turns in viewing order. At each turn, name what the audience expected and what the performed event changes. Repeated gestures can serve different functions; say what each repetition changes. A scene can carry several turns. One action can carry several stages. Keep story causality distinct from the order in which the audience discovers it. A short can open on the outcome and pay off its cause at the end.

## Check and show each candidate

1. Send `scenario_check {synopses:[{direction,text,primaryHookType,storyStages,displayLanguage,beatModel,beats}]}` with the selected hook factors when applicable. Use prose alone in `text`. Write the answers and beat names in the user's requested language; the story itself keeps its episode language. For Korean presentation use `displayLanguage:"ko"`. Each beat has `{name,functions,quote,turn}`. Quote consecutive visible text from that passage. Excerpts appear in viewing order. `compact` needs opening_image, catalyst, finale and final_image in order and accepts other fitting functions. Several functions can share one passage. Keep the initial condition and the changed result on distinct beats, even in a single shot. For a full Snyder sheet choose `snyder15` and give each of the fifteen functions its own turn and source passage in the [catalog order](../_shared/episode-authoring/beat-functions.json). Use the full sheet when requested or when a longer film benefits from its act structure. Derive scene lengths from performance.
2. The initial result gives `reviewPackets[direction]` and a pending reading. Give **only its audienceText** and the five questions above to a fresh reader. Ask for a separate answer and a concrete verbatim quote per stage, the words or action that establish the cost, and anything the reader could not reconstruct. The reader identifies the alternatives and their prices in the choice answer. The coordinator associates each quote with its 1-based beat, attaches the real reader ID and packet revision, and sends the same candidate with `reading:{readerId,revision,stages:{lack,goal,obstacle,choice,change},cost,unresolved}`. Each stage is `{answer,beat,quote}`. The cost is a quote. Only the reader can resolve a missing cause after a rewrite. After the blind answers, show the reader the beat sheet. Ask which performed event supports each stated function and change, including every turn in a full sheet. Record any unsupported turn in `unresolved` and rework it. Repeat the reading on changed prose or beats.
3. Resolve all findings. Run the existing reality and opening reviews. Give the opening review just its usual prose, hook, factors and cues. After any rewrite, check the final candidate again. **Show the complete returned `handoffs[direction].presentation` in the user-facing response.** Append the opening disposition and outstanding factual findings. For an episode, save that handoff's `document` as the content of `synopsis.md` using `story_write` and read back `story_read.synopsisPresentation`. This document stores the prose and its evidence once. A draft with missing evidence can be saved and resumed. Report the missing evidence if the user requests that draft.
4. Expand the selected handoff. Place its `revision` in `scenario-json.synopsisRevision`. Put one distinct, stable performed event key for each synopsis beat, in viewing order, in `synopsisBeatEvents`. Multiple events can occur inside a scene. Preserve a concrete action phrase from each selected beat in its performed event. Carry each of the five stage excerpts into its mapped performed event and keep the cost excerpt in the event for that price. When a performed event and a synopsis passage do not contain one another, give `synopsisBeatAnchors` as a parallel array of verbatim source excerpts shared by the corresponding events. The detailed story can expand around these anchors. Write the actual action or line into the event. Give the decisive choice a `requires` link to its motivating evidence when they occupy different beats. Keep the hook, selected direction and hook factors. Check the file with `scenario_check {path,authoring:true}`.
5. At story completion, give a fresh reader the audience export from `check-scenario.js scenario.md --text`. At storyboard completion, use `check-story.js storyboard/ --sent`. On a motion graphic, trace the visible changes in its ordered graphic beats. For supplied footage, describe the action in the recorded clip. Ask for a retelling (who wants what, what other course was open, what was sacrificed, what changed), an exact performed quote per turn, the quoted cost and any unresolved findings. Map the reader's evidence back to beat order after the read. Compare the blind retelling with the selected synopsis. Check who made the decision, what option they gave up and what it cost. If the draft has substituted a different loss or character, return it for repair even if all quoted passages exist. When the board translates or adapts an action, first preserve the blind retelling. Then show the reader the `sourceAction` and performed `passages[0]` pairs from `storyboard_read.scenarioContinuity.beatCoverage`. Obtain one `decisionRead.adaptations` entry for each such pair: `{key,sourceQuote,shotQuote,equivalent,reason}`. Quote both fields in full, and explain whether the same person does the same thing and pays the same price. A different sacrifice is an unresolved mismatch. Repair the shot and have its new revision read. Quote the price on the choice or cost turn. Call `production_workflow {episode,action:"complete",authoringStage,expectedRevision,decisionRead:{revision,readerId,retelling,beatQuotes,cost,unresolved}}` against that stage's current revision. Preserve the actual reader ID. Repair the source when the reader cannot recover a turn. Reuse a completed handoff only while its revision is current.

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
