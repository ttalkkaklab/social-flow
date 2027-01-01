# Pacing a story around what the viewer can predict

Use this pass on new or substantially rewritten fast serial fiction, and when
the user asks for a sequence limit or genre pacing. Apply it to the writing before
locking speech. For an inline idea show the plan in prose. For an episode store
`pacing` in the existing `scenario-json` object. Outside the channel rule below,
existing boards, small repairs,
factual work and stories without a pacing plan retain their workflow. Never
silently remove the plan to clear a finding.

## Contents

- [Time each sequence](#time-each-sequence)
- [Write the consequence before deciding how many shots to use](#write-the-consequence-before-deciding-how-many-shots-to-use)
- [Connect local answers to the next action](#connect-local-answers-to-the-next-action)
- [Check the actual changes of view](#check-the-actual-changes-of-view)
- [Direct the performance and sound](#direct-the-performance-and-sound)
- [Author the clocks](#author-the-clocks)
- [Check the first reading and the rereading](#check-the-first-reading-and-the-rereading)
- [Board, prompts and the finished edit](#board-prompts-and-the-finished-edit)

## Time each sequence

Every channel uses one ordered set of six steps per sequence. The extra
version 2 `pacing` plan with the `fantasy` profile applies to episodes in
`data/isekai-minimap/episodes/`, including production copies. Rehearse the goal,
attempt, discovery, judgment, choice and consequence before locking dialogue.
Give each complete sequence 30–80 seconds, including both endpoints. Aim for
30–50 and treat 80 as a ceiling. Isekai Minimap keeps its full range without a
target. Show what the person wants early.

**One governing question per sequence.** The audience should leave it with one thing.
Smaller answers may change the odds, the cost or the open choices while that
question stays open.

- End on its answer and the reaction that lets it land. When somebody then sets out
  to do something new, such as a gift in return, an explanation or a second errand,
  that is the next sequence and needs its own resistance and choice. Otherwise cut
  it, even when it is pleasant. Moving the boundary alone changes nothing on screen.
- Make the resistance count. Take out each refusal or failure on its own. Keep it if
  its absence changes the next choice, method, cost or relationship, or loses a
  laugh. Otherwise rework it or cut it. In factual work the resistance is a limit,
  a counterexample or a failed check. Never invent a conflict.
- Bring in each fact where somebody uses it. Several new facts in one exchange
  crowd out the one the story needs later.
- When a sequence ends too soon, develop a consequence it already has or revise the
  premise. Never pad it or join a turn that answers a different question.

The [genre clocks](#author-the-clocks) run across sequence boundaries and keep their
own limits.

If a skill demonstration changes what the hero can do and the next problem is
buying clothes, finish the demonstration with its own consequence. Let that
result motivate the purchase. Check that each sequence earns a distinct choice.

Block the exchange in continuous views up to 14 seconds where the model
allows it. Keep several lines and their responses in the same view while
[the deciding change wins the frame](directing-grammar.md#the-deciding-change-wins-the-frame). Rehearse a shorter version before cutting away.
Save the [shot evidence](storyboard-design.md) and read
`storyboard_read.sequences[].timing` (v1 uses `storyCycles.timing`) after every regrouping or trim.
Once the six steps and the answer are bound, read `sequenceReview.findings` before any
set is built. `sequence_after_answer` names the shots that run on past the answer.

- `plannedSeconds` follows the authored performance. `rawSeconds` includes
  the model's minimum length and rounding for each take. A shared take pays
  that cost once. A split take or unknown grid can leave this value unknown.
- `editedSeconds` uses the retained shot ranges in playback order, including
  inserts. Untrimmed shots keep their generated tails when the model is known.
  An unresolved shot stays unknown. Fix it before approving the board.
- `steps` locates the first evidence shot for each stage in seconds from the
  start of the sequence. Several stages may share a shot. Ask a cold reader when
  they understood the change. Check a goal first shown after 10 seconds.

Check both the shot groups and the time between witnessed answers. A complete
sequence outside 30–80 seconds blocks handoff even with a pacing hold. Count the
closing reaction in the final sequence. Keep the timestamp of the actual choice.
Splitting the shot list alone cannot shorten the wait.
Flow checks requested clip lengths across a batch before the first submission
and checks accumulated takes again on each new request. Drafts remain editable.
A longer raw take can pass with explicit trims. For views of the same clip
use ordered source intervals. For example, keep seconds 0–4 and 4–8 in two
views of an eight-second take. Check that speech, clues and reactions survive.
Flow requires untrimmed shots for new submissions. Choose request lengths that
fit the sequence before sending them. Use trims only on routes that support them.
Compare the selected cut with the estimate using the measured read below.
After a change to a sequence, review the updated storyboard revision.
Keep prior takes and review notes available while repairing older episodes.

## Write the consequence before deciding how many shots to use

1. Give someone a concrete want, something to lose and a mistaken belief. What
   outcome will a stranger root for or fear? What evidence lets them predict it?
   An unanswered question with no consequence needs a stronger situation.
2. Name the live alternatives. Let an attempt change the cost, knowledge or
   options. Give a local answer, show the affected person's choice, then use the
   result to force the next problem. One action can do several jobs. Vary relief,
   [humor](causal-dialogue.md#make-the-situation-funny-not-only-its-labels) (via [story humor](../../story-humor/SKILL.md)), dread and surprise. A long mystery can run across several local answers.
3. For a pivotal line try a direct reply, a wish or deflection and a silent action.
   Keep the shortest version that preserves the relationship and stakes. Ask what
   the speaker sincerely wants even while concealing something. Compare what the
   listener can know with what the viewer suspects. Guard the gap until the reveal.
4. Test the cut without the line. Prefer the existing shot when a glance or a
   transfer of custody is legible. Use an insert for a decisive detail, a two-shot
   for the distance between people, or stay on a listener when their choice
   changes. Keep speech that does the work of refusing, promising, confessing or
   delimiting what a witness heard. Compare a shorter version of the longest waits
   before writing shot lists. Never delete locked words only on the board.

For example, a singer is asked whether she can sing. “I'd give anything for a
voice like yours” may sound envious. Later a child recognizes her lullaby. She
wanted to be heard on stage but discounted the voice her child already loved.
Try the line as genuine admiration. A furtive look or a sinister sting would
settle the question too early. If the listener already knows the singer's history,
give them a tactic consistent with that knowledge.

## Test the choice before writing the setup

For new paced fiction and rewrites, start with each person's goal and what
they could perceive at that instant. Draft the simpler version first. Remove
the later reveal and any gesture added to make it possible. Would this person
still act now? If ordinary behavior gets them there, keep it. Do not add a
witness, demonstration, overheard line or insert just to justify a destination.
Try a failed attempt before revealing the next clue. A failed search can
change what someone tries without giving them knowledge of the answer.
Separate an opportunity from a certainty. A plan can fail. Its author cannot
count on a stranger making an arbitrary choice.

For every pivotal decision that depends on hidden information, coincidence or
a demonstration, include a private row in `pacing.motives`. Use the action
event's `actor` (its character ID), `at`, and one decisive earlier direct
prerequisite in `source`. Record what they want in `goal`, how they learned
the relevant fact in `access`, what they cannot yet know in `unknown`, and
what they would do without the convenient setup in `withoutSetup`. Use all
necessary prerequisites in the event itself. For example, a parent recognizes
a child through the glass and lets him in. The parent need not know why he
returned. If a second knock adds nothing, drop it. Keep these notes private.

Freeze the first account before showing keys. Ask what the person could
actually perceive, what remains uncertain, and what they would have done
without a helpful setup. Only then add `choice` to that action's existing
`pacingRead.observations` row. Use the viewer's own `goal`, `access`, `unknown`,
`withoutSetup`, the earlier `source`, a verbatim `quote` of that source and
`verdict` (`earned`, `forced` or `unclear`). The outer quote still cites the
action. Preserve objections outside the writer's list too. If the viewer
identified a different source, reconcile the action and its prerequisites
before a fresh read. A missing plan shows as unverified. Check the actual
line of sight and audibility again on the board and in the edit. A matched
quote alone cannot prove access or a plausible motive.

## Connect local answers to the next action

Speed comes from one decision forcing the next. Before planning shots, play the
opening as a single conversation. Can a stranger tell why the person needs
something now? Would they still make this gesture if no later clue depended
on it? Replace a contrived demonstration with an ordinary task and keep the
person and the task visible together. When a new ability changes a familiar
action, show the unchanged baseline, the separate cause and then the result.
Let the listener finish processing a clue before the question it provokes.
Keep the answer and its effect together when the effect still wins that frame.

For new or substantially revised stories set `pacing.version` to 2 and include
`pacing.links`. Earlier versions without links report unverified connections.
The opening uses a null `from`. Its `at` identifies the opening action. If a separate first event prompts it, set
`cueAt` to that first event on both the plan and the reader's link, quote it
in `cue`, and connect the action with `requires`. For example, the child knocks
and a parent answers. Do not point both fields to the child's knock when the
response is a separate action. Keep a single event when it contains both.
Record what the viewer expects before revealing the choice. Preserve any unclear first impression even after a later
answer explains it.
Every local or major answer before the last performed moment points
to the first action it motivates, by the next answer at the latest. Connect the opening to the first answer with performed prerequisites.
Do not use circular dependencies or future cues. Give each response
a direct or indirect `requires` path to its cause. The next answer must in turn depend on this response. When the response itself answers the next question, cite the same key. Two different events
can share a moment, an angle and a continuous take.

```json
[
  {"from":null,"at":"ask","because":"The last coach is about to leave and she has no fare."},
  {"from":"refusal","at":"offer","because":"When the driver refuses a second passenger, she offers the child her seat."}
]
```

On the first read withhold these links and the board notes. Ask what each
person wants, what made them act now, what changed and what they expect to
happen next. Only then match the reader's own observations to the event keys.
Add `links` to `pacingRead` at each handoff. Each row has the same `from` and
the recovered `at`, a verbatim `quote` from that event, `clarity` (`clear`,
`unclear` or `unrelated`) and the reader's `reason`. Preserve disagreement.
Quote the initiating event in `cue`. At the opening, cite its immediate
evidence in `cue` and give the reader's account of the person's `motive`.
If both refer to one event, ask the reader who made what choice. Preserve
the answer in `reason`. Ask the same question if the choice and the next
answer share an event. In both cases the timestamp locates the evidence.
Treat the decision time as unverified until the viewer identifies the action.
When the action comes later, cite it separately in
`at` and `quote`. A motive alone cannot establish the choice.
Where a reaction precedes a later decision on the same causal path, include
`reaction:{at,quote}` for that first response. Compare the gap until the
response starts with the longer wait for the decision. Remove a detour or bring the
choice forward before shortening a look, breath or line. A micro cue can
change a prediction without advancing the underlying choice.

## Check the actual changes of view

For a measured cut with links, supply `pacingTiming.views`. List every
composition in playback order, including cutaways inside a board row.
Use a stable name for the same view and cumulative end seconds through the
last narrative frame. Every row begins a cut by default, even a same-angle
jump. Set `continuous:true` only on a continuation of an unbroken angle,
such as an overlay split. A face, a doorway and the return to the face are three views.

```json
[{"view":"driver","end":2.4},{"view":"ticket","end":3.2},{"view":"driver","end":6.8}]
```

Three changes within 2.4 seconds or two changes within one performance
prompt comparison with an uninterrupted performance. Use `pacingTiming.spans`
to mark a sentence or exchange crossing event boundaries. For example,
`[{"start":1.2,"end":6.4}]` keeps a return after a long pause in the same
review. Without these spans check `pictures.switches` against the soundtrack. There is no
minimum shot length. Inspect
`pictures.bursts` and compare both versions at playback speed. Can a new
viewer tell who is speaking, which moment a prop belongs to and whose
reaction follows? Repeating a picture of a noun in the line rarely helps.
Keep a cut that changes the viewer's inference or reveals otherwise hidden
evidence. On a board or measured review supply `pacingRead.pictures` with each flagged
`cut` number, `clarity` (`clear` or `unclear`) and a specific `reason`.
Report an objection to any cut, including a single isolated insert, with
its `cut` number from `pictures.switches`, `clarity:"unclear"` and your reason.
For a clear judgment attach ordered `switches` for each transition, including
returns. Each names the entering `view`, a `time` inside it in seconds, the
observed `cue`, the resulting `change` and what would be lost `withoutCut`.
Use distinct evidence for each switch. Changing a sequence number adds no evidence.
When the same change and loss recur, explain the different effect of this return
in the switch's `difference`. A repeated glance can mean something new. When a number is itself a clue,
quote the number accurately and explain why it changes the inference.
Give each return its own effect. Copying a difference or renumbering it
leaves the switch unresolved. Keep the second viewer's findings with the edit.
If the viewer cannot say why, record `unclear` even if a later scene answers it.
Compare every unexplained gesture in the reader observations with a version
that removes it. Keep the reader's question and a specific reason for retaining
or replacing the action. Distinguish curiosity about a secret from confusion
about what a character just did. For example, “Who owned the ring?” can
express interest. “Why raise it now? I lost the thread” needs
`engagement:"unclear"` even on a gesture outside the planned turns. Record
the actual next question or the satisfaction of seeing it answered.
On a board use the entering shot ID
as the view, describe the predicted loss and omit time. Board clocks are
estimates. Only an edit review can supply observed seconds. Preserve the first account
before mapping cues. Have a second viewer check the cited effects against the
clip when phrases repeat. Report a disagreement as unclear. These checks
cannot certify the meaning of an observation or authenticate a reader.
Where a board exists, compare `pictures.comparison` against the planned shots.
Each difference shows planned shot IDs and actual entries by performed moment.
Supply the originating `shot` ID on each measured view to compare order too.
Without IDs or matching view names, only counts can be compared. Archive
analysis without event boundaries reports `density_only`. It cannot attest
to uninterrupted delivery.
A recut can legitimately remove a distraction. Verify the change in context.
Recheck the current edit after every change. State which intervals were
sampled, heard separately or watched in sync.

## Direct the performance and sound

For each pivotal performance or sound-led clue write a `pacing.performances` row.
Use `at` for the performed event that proves it. Combine directions at the same
event. Use `via` for the primary carrier (`action`, `insert`, `reaction`, `sound`,
`music`, `silence` or `dialogue`). Choose only what the scene needs.

| What the viewer needs | Try these alternatives before explaining |
| --- | --- |
| Cause and effect | Match the action, isolate a detail, interrupt a gesture, contrast before and after, omit the routine middle. |
| Want and pressure | Give the line subtext, change blocking, stage a two-shot in depth, shift focus, follow an eyeline. |
| A fair surprise | Plant and recover evidence, repeat a shape, contradict speech with picture, restrict viewpoint, let a question trigger a memory. |
| The cost of a choice | Contrast adjacent scenes, play a tactic, stay on the listener, carry outgoing audio over the cut, leave a beat of quiet. |
| A reason to continue | Trade a resolved question for a new one, lead with incoming sound, break off a sentence, break an established pattern, return from the object to the observer. |

**Acting.** Separate what the writer knows from what an actor can play. Use
[Judith Weston's relationship and action approach](https://judithweston.com/web/archive/top-10-ideas-directing-actors).
Who wants what from whom right now? What did the partner just do? Try two
tactics on the same line. Preserve the character's usual rhythm, status and
knowledge. Choose one tell that fits the framing. Let the listener complete the
exchange with a choice. Protect the time they need to make it.

- Map the immediate trigger to `acting.context`, a playable action toward the
  partner to `intent`, a change to `emotion`, a visible cue to `visual`, and
  phrasing to `direction` or `vocal` on the spoken line. These fields can all
  reach a model. Keep secrets and alternative interpretations in the plan.
  Never embed stage directions in spoken words.
- For example, after the lead invites her onstage, the singer tries to give the
  lead the spotlight. She turns the microphone back toward her. Start lightly,
  let the last word soften. The lead waits instead of taking it. In a hand insert
  direct only the transfer. Put the listening face in the next setup if needed.
- For a shot call, write the trigger in the opening state, the readable move in
  the shot action and the response in its closing state or the next shot. The
  compiler drops redundant action-event prose when all three states are set.
  Check speaker and words against the compiled dialogue, vocal instruction
  against its direction and physical cues against the shot action. Inspect the
  final provider text after compression. Restore a dropped cue before submission.
- The [H3 overview](https://platform.minimax.io/docs/guides/video-prompt)
  describes multimodal inputs. Use the current adapter's actual supported slots.
  [Veo guidance](https://cloud.google.com/blog/products/ai-machine-learning/ultimate-prompting-guide-for-veo-3-1)
  separates dialogue from ambient sound. [Runway's examples](https://help.runwayml.com/hc/en-us/articles/39789879462419-Gen-4-Video-Prompting-Guide)
  illustrate converting abstract feelings into motion. These are authoring
  techniques. Check the chosen take before crediting any performance.

**Sound.** First test the picture with the explanatory line removed. Listen
without the picture to check who is speaking and what causes the sound. Then
compare natural sound alone with the proposed score. Ask what each version makes
the viewer expect, when, and whose side they take. In [two experiments](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2020.02242/full)
music changed reported empathy and anticipation. It cannot prove a precise fact
such as who owns an object. Keep the decisive evidence on screen or audible.

1. Tie an off-screen sound to a source before using its return to direct a look.
   Carry it across a cut only when its timing still identifies the right cause.
2. Try removing music around a breath or a small change of mind. Retain room
   tone and the physical cue. A missing expected sound works after establishing
   the pattern. Mark the source and listener in the board's audience sound plan.
3. A recurring motif can signal an unseen presence, as in [this analysis of Jaws](https://thelegacyofjohnwilliams.com/2020/11/06/jaws-at-45/).
   It can also identify a culprit too soon. Test a motif for the shared wish
   instead. Change its ending at the payoff. Compare with the dry version.
4. Route a selected musical idea to `story_music` with its entry, exit, role
   and return reason. Keep the score separate from dialogue and avoid masking
   a key syllable. Record a planned cue as unverified until heard. Never credit
   an unplayed cue as a clock reset. A slower passage that makes a decision
   audible can earn its duration.

## Author the clocks

Choose the closest profile. These are editorial presets to try, not audience
retention statistics. Each clock begins at the opening and runs through the last
story moment including silence and the unfinished tail. Branding and CTA sit
outside the narrative. A cut, location change, new speaker, part boundary, camera
move, music cue or paraphrase alone cannot restart a clock.

| Profile | Local maximum in seconds |
| --- | ---: |
| short_comedy | 10 |
| short_drama | 15 |
| fast_serial_drama, fantasy, mystery | 30 |
| fantasy in Isekai Minimap | 80 (minimum 30) |
| romance | 40 |
| emotional_drama | 60 |

- A `micro` cue changes a prediction or a relationship. More than 10 seconds
  without one warns. Look at the reaction before shortening the hold.
- The sequence clock (stored as `cycle` for compatibility) changes the situation by answering a live question. It also closes
  the micro interval. Aim at 22 seconds with the 30-second preset. Other targets
  scale with the maximum. Isekai Minimap uses its full range without a fixed
  target. A local overrun calls for a rewrite.
- A `major` turn changes the stakes of the larger story and closes all three
  intervals. Aim for one within 90 seconds. A longer wait only warns, since
  readers differ on what counts as major. Do not relabel a turn to clear it or
  force the central secret out early. A consequential loss can be a major turn.

Use a unique event key for every action and line across the episode. Put an
estimate in seconds for each solo action including a wordless hold. For speech
the language rate supplies a floor. A rehearsed estimate can lengthen the line.
An action linked by `withGroup` shares the line's time. Supply a longer estimate
if the action outlasts the words. Use one change per simultaneous group, anchored
to the event that proves it. Put the closing reaction inside its question when
it is the answer. A nonterminal local or major turn names its next consequence.
Keep the closing discovery and the response. Do not stretch an episode to fill
a target.

Use [character evidence](story-knowledge.md) alongside timing. Mark who saw the offer and how it affected the wish. Include each actor’s actual sources in the event and in the independent handoff.

This fragment uses existing keys. The setup is a spoken wish. The final action
shows the child matching the lullaby and joining the singer. In the events,
begin with action `offer` (“The lead offers her the microphone.”). Let `wish`
require `offer`, `listen` require `wish` and `join` require `listen`. List every
necessary dependency once. Keep incidental gestures out of `requires`.

```json
{
  "pacing": {
    "version": 2,
    "links": [{"from":null,"cueAt":"offer","at":"wish","because":"The lead offers the singer the microphone."}],
    "profile": "fast_serial_drama",
    "estimates": {"offer": 2, "wish": 3, "listen": 4, "join": 3},
    "turns": [
      {"at":"wish","level":"micro","change":"The understudy seems to envy the lead."},
      {"at":"join","level":"cycle","question":"Will anyone know the tune?","stakes":"The singer is about to give up.","change":"Her daughter sings the second verse.","answer":"One person has remembered every word."}
    ],
    "performances": [
      {"at":"wish","via":"reaction","trigger":"The lead offers her the microphone.","intent":"Give the lead the spotlight.","cue":"She turns the microphone back toward the lead.","response":"The lead leaves it between them.","withoutLine":"The refusal remains clear but her admiration is lost. Keep the wish."}
    ],
    "echoes": [
      {"plant":"wish","payoff":"join","first":"She has no singing voice.","truth":"She discounts the voice her child knows.","performance":"She looks up at the lead with an open smile."}
    ]
  }
}
```

`echoes` is for intentional reinterpretations. Pair the precise events, even
inside one scene. Keep the synopsis promise links and any scenario `setups`
consistent with them. Do not invent an echo in every exchange. Keep all private
intent here, outside visible action, audience labels, speech and model text.
Use neutral keys. Before delivering prose inspect `story_read.pacing` and
`scenario_check {path}` with the path to scenario.md. Draft writes report findings
without losing the draft. Read `longest`, then compare `windows` and `turns`.
If two variants leave the same guesses and the same emotional cost, use the
shorter one. Repair the text first, reread it, then update affected pictures.

## Check the first reading and the rereading

During the existing independent read, hide all plans, character secrets and
future events. Give only `scenario_check {path,throughEvent:N}` prefixes or
the board's audience performance prefixes from `check-story.js --text --through=N`.
Opening sounds appear at their performed moment. A delayed cue with no
resolved timing waits until the end of the shot, as do shot-wide sounds. Keep these descriptions limited to what one hears. For a
more precise sound change put the physical source and its audible result in
the corresponding performed action. Do not send the whole report, file, author tab or keys. Record what the reader
wants, fears or expects and the exact cue that changed it. Include where they
stopped caring. Ask for the first impression before the next prefix. Afterwards
ask what the reveal changes about earlier lines. Only then map the quotes to keys.
Keep the reader's original words and actual reader identity.

For a paced scenario, add `pacingRead` to the existing revision-bound
`decisionRead` at both story and storyboard handoffs. Use the evidence from that
stage. Board quotes refer to performed passages including translated actions.
Consolidate observations at the same key. Example of the additional field:

```json
{
  "pacingRead": {
    "links": [{"from":null,"cueAt":"offer","at":"wish","cue":"The lead offers her the microphone.","quote":"I'd give anything for a voice like yours.","motive":"She wants the lead to sing.","clarity":"clear","reason":"She turns the microphone back."}],
    "observations": [
      {"at":"wish","quote":"I'd give anything for a voice like yours.","level":"micro","impression":"open","delivery":"landed","noticed":"She turns the microphone back.","reading":"She seems to wish she could sing."},
      {"at":"join","quote":"Her daughter joins in on the second verse.","level":"cycle","engagement":"invested","payoff":"reinterpreted","reading":"Her child knows it by heart.","interest":"I wanted someone to recognize her voice.","reread":"The singer only counted applause from strangers."}
    ]
  }
}
```

When several plants share one reveal, replace the single payoff and reread
with one entry per plant on the reveal, for example
`rereads:[{"plant":"wish","payoff":"reinterpreted","reread":"She wanted an audience."},{"plant":"pause","payoff":"reinterpreted","reread":"She was waiting for her daughter."}]`.
Record a lost or repetitive stretch even when the author did not predict it.
An unplanned observation never resets a clock.

Use `plant` for an observation with no clock reset. Record an explicit judgment
after gathering the reader's own words. For local and major answers mark
`engagement` as `invested`, `lost` or `unclear`. For an echo mark the first
`impression` as `open`, `exposed` or `unclear` and the `payoff` as
`reinterpreted`, `unchanged` or `unclear`. A suspicion can remain open. A
reveal already certain at the plant needs repair. For each performance record
the visible or audible evidence in `noticed` and judge `delivery` as `landed`,
`missing`, `telegraphed` or `explained`. Do not turn a negative judgment into
a positive label. A plan cannot stand in for what the reader perceived. Cover every turn and both
ends of every echo. Give each local or major answer an `interest` in the reader's
words and each payoff a `reread`. Mark a disguised repetition `repeat`, a
missing or illegible cue `unclear`, and a smaller change at its actual level.
A disputed reset cannot shorten the wait. Fix the evidence or demote the turn.
For repeated words that do change the outcome cite the new cost or response in
`difference`. If a witness saw no reason to care, revise the setup. Never invent
an affirmative observation just to pass a handoff.

Only preserve a genuine exception that the reader can locate. For example,
`holds:[{"level":"cycle","from":"accusation","to":"bow","at":"breath","quote":"She starts an answer, then closes her mouth.","reason":"We wait for a denial and see her choose silence."}]`
inside `pacingRead` covers only that overrun. Copy the exact endpoints in
`windows` (`from:null` at the opening). The quoted event must occur inside
the wait. A held final reaction after the last event can cite that event with matching endpoints. Do not exempt a different tier, all performances or a whole genre.

## Board, prompts and the finished edit

Bind the events in `pictureBeats[].scenarioEvents` and the corresponding moments.
Check `storyboard_read.pacing` and the writer disclosure on the Story tab.
The estimate follows playback including inserts and splits. For shot video,
resolve the saved episode model and approved camera pairs. A short line
still occupies the model's minimum clip unless the editor trims it.
Use the native subtitle-free action and group the fragments of each utterance
with a single sentenceId so its reveal follows the right line. For a scene or
part with one `h3Pacing.seconds` or `durationSeconds`, the checker distributes
unstaged time by rehearsal weight. Leave shot times out of those directions. Explicit action endpoints take precedence. Trimming away a timed cue
requires a new placement. Other changes sharing a shot use rehearsal weights
to estimate their positions. Unknown timing or
missing evidence requires repair. Never add per-shot clocks to a generation
prompt to satisfy this review.

Give the model a playable trigger, visible action and result, the exact locked
line with its speaker and delivery, and the listener's response. Keep private
motives and the future twist out of the model request. Check the actual compiled
request and the chosen take. A line on a listener's reaction must stay with the
original off-screen speaker. Inspect the delivered voice, image, prop, order
and reaction. Keep speech on the video model's native soundtrack.

After viewing a cut, call `scenario_check` with `path` and
`pacingTiming:{scenarioSha256,source,editSha256,durationSeconds,ends,views}`. Copy the SHA from
the current scenario report, name the exact take or edit in `source`, and measure
from the narrative opening to each event's end. For example
`ends:{"offer":1.2,"wish":3.2,"listen":8,"join":11.4}`. Supply every moment. Where scenes.js exists the tool maps quotes to the directed passages, including adapted actions. Use one key or
the same end for concurrent events. Include trailing silence in durationSeconds
and exclude the CTA. Never substitute requested model durations. An optional
`pacingTiming.pacingRead` supplies observations from this cut. Without it
measured seconds still use provisional semantic landmarks. This read-only
comparison does not approve media. If speech, timing or acting drifted, report
the affected event, repair the responsible stage and check the next version.

First submit the timing alone. Hash the actual media in `editSha256`. Save
the independent first account before showing any author notes. On the second
submission attach the actual reader ID and the returned `editRevision`.
Replace the illustrative hashes and observation list with the current values.
An empty pictures list is appropriate only when no cluster was flagged.

```json
{
  "pacingTiming":{
    "source":"cut-4",
    "scenarioSha256":"<scenario SHA-256>",
    "editSha256":"<movie SHA-256>",
    "durationSeconds":6.8,"ends":{"ask":2.4,"refusal":3.2,"offer":6.8},
    "views":[{"view":"counter","end":3.2},{"view":"child","end":6.8}],
    "pacingRead":{
      "readerId":"<first viewing session>","editRevision":"<returned digest>",
      "observations":[
        {"at":"refusal","quote":"Only one may ride.","level":"cycle","reading":"The driver refuses the second rider.","engagement":"invested","interest":"Can the child get home?"},
        {"at":"offer","quote":"She hands the child her ticket.","level":"major","reading":"She gives up her own seat.","engagement":"invested","interest":"How will she get home?"}
      ],
      "links":[
        {"from":null,"at":"ask","cue":"The last coach is leaving.","quote":"The last coach is leaving. She asks for two seats.","motive":"Both need a way home.","clarity":"clear","reason":"They will be stranded."},
        {"from":"refusal","at":"offer","cue":"Only one may ride.","quote":"She hands the child her ticket.","clarity":"clear","reason":"The child can travel in her place."}
      ],
      "pictures":[]
    }
  }
}
```

To include a measured comparison in a local review export, save the
`pacingTiming` object itself to the episode's `.work/pacing-timing.json`.
Regenerate the review. The writer tab keeps it separate from rehearsal
and flags obsolete event data. Recheck the named media hash against the cut.

Report automated timing separately from independent comprehension. Without
view boundaries report picture continuity as unverified. Only an actual
viewer can describe the performance. Do not infer viewer approval from a
structural pass or claim real-time viewing from frame samples.
