# What each character can know

Before pitching even a single sequence in chat, read the last approved exchange and the relevant world rules. Answer **how does this person know that, at this instant?** Trace the person who acts and each person who responds separately. The writer, viewer and other characters may have different information.

## Write the turn

1. Start with a concrete want and the attempt that fails. Identify what each participant saw or heard before the attempt. Quote prior canon when it matters. A profession, a genre convention or an ability on a character sheet cannot establish that somebody else knows it.
2. Give the unexpected result a perceivable form. Separate what changed from the explanation the character suspects. A private display can change its owner's judgment. Someone standing beside them might see only a flinch.
3. Let uncertainty affect the next choice. A frightened character can ask, guess, test or bluff. If they test a guess, give it a possible failure and a visible result. Show which observation confirms, narrows or overturns the guess before anyone relies on it as fact. Keep ordinary reactions short.
4. Follow the cost or consequence into the next event. Remove the explanation, the transfer and the test one at a time. If the next decision still assumes missing information, restore the cue or change the decision. Apply the same check after shortening a scene.

For example, a courier sees a private delay alert. Her passenger sees her stop. The passenger can ask what happened. Only after hearing the delay can he propose a specific later connection. Hearing “we're delayed” gives him no exact departure time. If a previous episode established a shared signal, check the actual scene and show the relevant reminder in this performance. Do not invent prior knowledge to save a line.

## Carry the evidence forward

**Synopsis.** Read the prose alone. For the decisive choice return `reading.knowledge` with the deciding `actor` (map the reader's description to the stable cast ID after the read), `stance`, 1-based `beat`, verbatim cue `quote`, how the cue reached the actor in `access` and the remaining `unknown`. Cite a passage before the choice, even within a compact beat. Keep the account in the handoff. Fix a missing inference in the prose.

**Detailed story.** In fiction and adaptations give every dialogue line, inner thought, dependent character action and pivotal choice a stable `key`, acting `character` and `knowledge`. Name the actor on a decision even in a silent scene or when the actor uses an inferred value. For an environmental result with a prerequisite, such as a light going out, use `environmental:true` and list its `witnesses`. A witness list alone cannot establish that nobody acted. Use `ordinary` alone for spontaneous speech or an action without an acquired premise. For `fact`, `hypothesis`, `probe`, `test` or `bluff`, give the remaining `unknown` and one or more earlier sources in `evidence`. Include their keys in `requires`. Quote each entire source, including any negation. Keep the synopsis actor, stance and cue in the decision's evidence chain. A compact beat can map to the decision with a separate earlier event for its cue.

- For `seen`, list the actual perceivers in the source action's `witnesses`. Use `[]` for an audience-only insert. Verify sight lines and personal access, including which person can read an interface. For a sound, stage the action of hearing it.
- For `heard`, use audible dialogue addressed to this character. A narrator, inner thought or private aside cannot inform another person. For overhearing, show the listener catching the words in a separate witnessed action. A claim can establish that the speaker said something while its truth remains open.
- For exact restricted information (a code, name or time), mark its first appearance with `privateDetails`, a list of literal excerpts. Carry the literal through each actual relay. For an independent discovery, stage a separate observation with its own witnesses and no prerequisite or knowledge claim. Give the action an explicit reason such as `"independentObservation":"The platform clock is readable from the queue."` A witness to someone entering a code cannot explain how that person got it. If the observer is named as the actor, include them among the witnesses. Cite that observation as a seen source in the later choice. A dependent action still needs its own actor and evidence even when someone watches it. For example, the passenger could read a public timetable. Mark the first occurrence only. Do not apply this marker to a common word.
- A linked motive must cite an accessible source. Include visible speaker and listener labels in `audience` when the viewer knows them. Never reveal a hidden identity there. A guess, probe, bluff or test alone cannot be the proof of a fact. When citing both a question and a result, say which one prompted the action and which establishes the fact. Cite the actual result. Private notes, timing links and character intent never substitute for performed evidence.

This fragment shows a transfer and a question. The passenger knows the report, not whether it is reliable.

```json
[
  {"key":"dial","kind":"action","text":"Her private display reads 12:54.","basis":"invented","witnesses":["courier"],"privateDetails":["12:54"]},
  {"key":"tell","kind":"dialogue","character":"courier","to":"passenger","text":"My display says 12:54.","basis":"invented","requires":["dial"],"knowledge":{"stance":"fact","unknown":"Is the clock running fast?","evidence":[{"source":"dial","via":"seen","quote":"Her private display reads 12:54."}]}},
  {"key":"ask","kind":"dialogue","character":"passenger","to":"courier","text":"Does 12:54 leave time to change trains?","basis":"invented","requires":["tell"],"knowledge":{"stance":"probe","unknown":"Will the next train wait?","evidence":[{"source":"tell","via":"heard","quote":"My display says 12:54."}]}}
]
```

**Storyboard.** Preserve each source and use in `pictureBeats[].scenarioEvents`. Play them in order. Recheck intermediate actions as well as synopsis anchors. If an adaptation introduces a private value, return to the story and establish access before staging it. In `shot_dialogue` give each addressed line its actual `to` cast ID and audible delivery. Supply only recognizable labels in `audience`, for example `{"speaker":"courier","listener":"passenger"}`. Check the speaker, intended listener, visible reaction, screen access and surviving action after every trim, reorder or translation. Review `storyboard_read.knowledge` and `storyboard_check`. If a partial edit cuts into a shot with an untimed clue, time the action or restore the shot before claiming that the evidence survived. If the needed cue was never in the story, return it to the writer.

## Independent read at each handoff

Give a fresh reader only the audience export, stopping before each risky choice. Withhold IDs, checks, the proposed answer, witness lists and future events. Ask who knows what, who merely suspects it, what they still cannot know, and what choice seems possible next. Then reveal the response and ask for contradictions. Challenge even a line marked ordinary. If a cue is visible only to viewers or its meaning is weaker than the claim, record the gap. Do not promote a guess because the writer later turns out to be right.

After the blind response, reconcile it with `scenario_check` or `story_read.knowledge.checks` for the story and the board's own checks for direction. Return one `decisionRead.knowledge` row per check, under the correct stage revision. Use the full performed wording at this stage, including translated action. For the final line above one row might be

```json
{"at":"ask","actor":"passenger","quote":"Does 12:54 leave time to change trains?","stance":"probe","evidence":[{"source":"tell","via":"heard","quote":"My display says 12:54."}],"unknown":"Whether the transfer is possible.","reason":"He repeats the reported time and asks about the remaining uncertainty.","verdict":"supported"}
```

For `ordinary` omit evidence and unknown. Explain the spontaneous response. Use `unclear` or `unsupported` for objections, including any extra missed decision. Repair the performance and obtain a new read. A `knowledge_read` finding names each field that differs. Take each one back to the reader, including a quote that is `not quoted whole`. The checker verifies the declared route, order, quotes and agreement. The independent reader must verify meaning, actual visibility and credibility. A provisional check, a timing pass and an archived approval cannot certify a new performance.
