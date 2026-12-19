# The scenario stage — three candidates, scored, then one pick (legacy)

**Scope (2026-10-16):** this file is the legacy candidate procedure for unversioned and story-v1 episodes. New work follows [character-led scenarios](character-scenarios.md) (`scenario-v2`, `story-v2`): as many alternatives as the decision needs, no fixed headings, no score bar. In every version, CTA fields, share triggers, scores, review records and freeze stamps are optional guidance that never gates generation; continue with reported findings and do not fabricate approval or a pass. Legacy episodes keep their existing checks. Production voice, budget, destination and publishing consent are unchanged.


Read [story-quality.md](story-quality.md) before drafting. It guides the meaning, evidence
and ending of every candidate. The seven headings are the suggested shape; modern parallels are optional,
the closing delivers the supported resolution, and CTA may be omitted without a reason. No score
waives a missing message or unpaid promise, and none drops a topic.

`scenario.md` is what the storyboard skill writes before §4 opens a shot: one page that
lays out the episode as an investigation while a story candidate still costs a page
instead of a board. Both formats run this stage. On long-form a candidate used to be a
54–66 KB `scenes.js`; on a short the board is small, but a direction row (question · hook
· hero) is too thin to judge whether a viewer would stay — that is the "flat" failure
the 95-point loop was built to catch.

The loop happens **after first research, the wow points and the three messages, before the
pick** (legacy-authoring.md §2.1 · §2.2). Three different episodes this topic could be — one topic cut
from each message, each message the so-what of one wow point — are written as three pages
**in one shape — the seven items below** (user directive, 2026-09-02) — the user sees
all three in full and picks (§Score: no reviewer on the attended path; autoproduce scores the
three once in scenario mode and prefers pages that cleared 95). Additional
research and the board come after that, on the winner only.


## Contents

- [Its status: an upstream input, not a second contract](#its-status-an-upstream-input-not-a-second-contract)
- [The wow first — the one thing that makes the viewer say "Really?"](#the-wow-first-the-one-thing-that-makes-the-viewer-say-really)
- [Messages first — three things today's viewer takes away](#messages-first-three-things-todays-viewer-takes-away)
- [Viewer engines — what the 95 bar actually scores](#viewer-engines-what-the-95-bar-actually-scores)
- [The three-candidate loop](#the-three-candidate-loop-storyboard-22-autoproduce-gate-6a)
- [What the page carries — the seven items](#what-the-page-carries-the-seven-items)
- [Template](#template)
- [What it does not do](#what-it-does-not-do)

## Its status: an upstream input, not a second contract

`research.md` is the model. It is written before the board, it is read while the board is
written, and afterwards it is a record — nothing downstream parses it and no gate counts
it. `scenario.md` takes exactly that place. `scenes.js` stays the one data source for
production, and this file never becomes a place copy is maintained.

The repository's standing rule is that a document holding a second handwritten copy of the
lines drifts — `storyboard.md` and `script.md` are named as the documents that suffer it,
which is why `storyboard.html` loads `scenes.js` directly and `make-script.js` renders
rather than transcribes. A prose scenario is the third copy unless all four devices below
hold.

### The four devices

1. **The prose is raw material, not copy.** §4 rewrites it into the board in the board's
   own words; it does not paste sentences across. This is the rule `ingest` already applies
   to a recording transcript ("raw material, not a script") and it applies here for the
   same reason.
2. **Approved anchor lines are the exception.** The hook's first sentence, the closing resolution and
   any chosen CTA line go across verbatim as §4's first edit — they are the lines
   scenario-craft §12 says to write first, and the user approved them with the pick. From
   the moment they land in `scenes.js`, `scenes.js` is where they live.
3. **It freezes when §4 opens.** Stamp `frozen: <YYYY-MM-DD HH:MM>` in the frontmatter on
   entering §4. After that the file is a record; a change of mind is made in the board and
   noted on the §7 screen, never by editing this page to match.
4. **The checker watches the clock.** `check-scenes.js` warns when `scenario.md` is newer
   than `scenes.js` — an upstream input that changed after its consumer is the drift this
   stage was built to avoid.

## The wow first — the one thing that makes the viewer say "Really?"

The order is fixed (user directive, 2026-09-09): **research enough → find the wow points →
decide three messages, each the so-what of one wow → cut one topic from each message → write
one scenario per topic.** A page written from a message with no wow under it is a list of true
sentences — the 2026-09-06 candidates were that: "The article lists names like matte, ash,
deep, and cherry … ash is brown mixed with gray", every item sourced, nothing the viewer did not
already expect, a feel curve that never left +1. The user's word for it was "a list of facts".

### What a wow point is

A wow point is a pair on the page: **what the viewer walks in believing** (Belief) and **what
the evidence actually shows** (Reality), with the gap between them wide enough that a viewer
would say "Really?" out loud. That gap closing is what a short's dopamine is — the viewer holds a
wrong picture, the episode lets them keep holding it, then the true one lands. Both halves are
written down, on Verified rows, before any message; a message is what the viewer can do with
the belief gone, and a topic is the event, mechanism or person that makes the reversal land.

**The lunch test.** Say the Reality half to a friend over lunch with no video attached.
"Really?" — a wow point. "I see" / "Oh, okay" — a fact, and a fact is body material, never
the row. "Obviously" — the viewer's own belief said back to them, which is exactly the
fact-list page. Only the first kind goes in the table.

**The belief test.** Would the profile §1 viewer actually say the Belief half? "Gears make
your legs stronger" — yes, most riders would. "Brown is only one color" — nobody believes that, so the
"reversal" that brown comes in shades is a definition, not a wow. A belief nobody holds is a
straw man, and story-quality already bans manufacturing a misconception to make a reversal
possible. When the research holds no gap, the topic has no short in it — change the angle or
the topic; do not write the page anyway.

Six shapes the gap takes — name one per row (legacy `check-scenario.js` matches the Korean enum values in the Type column). The type says what the hook stages:

| Type (legacy enum) | The gap | What the hook stages |
|---|---|---|
| `반전` (reversal) | what everyone assumes is the opposite of what is true — "gears create force" → no mechanism creates force, it only trades force for cadence (bicycle-gears #4) | the belief at its most confident — the viewer nodding along |
| `숫자` (number) | a figure that should not be possible — same legs pedaling identically, yet 10 vs. 14 rear teeth is a 16 km/h difference (bicycle-gears #6) | the ordinary situation the figure sits inside, the figure withheld |
| `숨은 원인` (hidden cause) | the real cause sits where nobody was looking — "surprise bill" → 98% was cache reuse (scenario-craft §11) | the symptom and the obvious suspect |
| `정체` (identity) | who or what it really was — the record's "volunteer", the "accident", the name on the door | the thing under its assumed name |
| `규모` (scale) | a small thing with a consequence out of all proportion — if one jar spoils, the family eats no vegetables until spring (ep07) | the small thing, with the consequence's clock already running |
| `내 일` (personal) | the viewer is already inside it and did not know | the viewer's own ordinary moment |

### Where it lands — `wow_lands`

Every wow has one landing item, written in the frontmatter as `wow_lands: "전개 #1" | "전개 #2" |
"전개 #3"` (Development #1–#3; legacy `check-scenario.js` expects the Korean label), and the page is built around that spot:

- **The hook stages the belief and withholds the reversal.** It puts the viewer inside the
  wrong picture (the table's third column) and promises the truth; it does not say it. The one
  exception is the result-first short (`hookType:"spoiler"`, §The seven items onto the board):
  there the reversal is the cover's first sentence and the Development items owe the second wow — why
  it is true, what it cost, where it breaks — and `wow_lands` names where *that* one lands.
- **Items before the landing deepen the belief.** Development #1 opens on the false answer when the
  research holds one (scenario-craft §11) — that is the belief spoken out loud and taken
  seriously, not yet taken apart — and any figure that makes the reversal surprising is held
  back until the landing (§8). The feel curve's minimum sits in this stretch.
- **The landing item is the peak.** Its last sentence is the reversal said plainly, on its
  claim, and the curve's maximum sits there (§7 · §12). Everything after it — the rest of the
  Development rows, the Closing — is what the reversal costs, where it breaks, and what changes now.
- **The closing is the message, delivered as a picture and a line.** With the belief gone, the
  close is the "ever since that day" frame — where the world stands after the reversal (the story
  spine's last step, the one most copies drop) — and over it the M# sentence in the narration's
  words, heard once, last (like *Knowledge Channel e*'s last caption: 20 years of five-minute pieces closing on
  one white line after the reversal). The line is not the reversal said again and not the
  picture described; it is what the reversal means with the names gone. The forwardable thing
  is that line, or the reversal in one sentence when the line is too general to pass on.

A page whose Reality half is stated in the hook (outside the result-first shape), or is never
said plainly in any Development item, has a wow on the frontmatter and none in the episode. That is
reviewer P0-16. A reversal that lands in a different item than `wow_lands` names, or below
the curve's maximum, is a directive — move the landing, raise the sign — not the P0.

### `research.md` §Wow — three or more rows, before §Messages

After the first pass closes and before any message, write `research.md` §Wow: **three or
more rows**, each `# | Belief | Reality | Type | On claims | → M#`. Three is the floor
because the first gap to arrive is the one the viewer also thought of (scenario-craft §13's
"list five, then pick"); a topic whose research holds one real gap and two strained ones
shows it here, on a table, before three pages get written from it. The Reality cell names its
claim rows, and it is a sentence that says what is true — a reversal that ends on "we don't know" is
not one. `check-research.js --direction` and the close both read the section: three rows, a
belief and a reversal on each, and every message citing a `W#`.

## Messages first — three things today's viewer takes away

The order is fixed (user directive, 2026-09-07, extended 2026-09-09): **research enough →
find the wow points → decide three messages for the viewer living now, each the so-what of
one wow → cut one topic from each message → write one scenario per topic.** A direction row
written before its message is a topic looking for a reason, and a message written before its
wow is a takeaway with nothing to make the viewer sit up for it — the "flat" page usually
started one of those two ways.

### The message

After the first research pass closes (storyboard §2.1: ten or more searches, three or more
Verified rows) and before any direction row, write `research.md` §Messages — **three rows**.
A message is one sentence in the viewer's words that **stays true with the episode's names
gone** — what a viewer of this channel, living now, understands, reconsiders or can do after
the episode (story-quality §Design step 2). Its shape is Egri's premise or McKee's controlling
idea: *what leads to what* — "blind trust leads to ruin", "justice wins when the hero is
smarter than the culprit", "a small request is big because a law stands behind it" — a value and its cause, told in
the present, with no figure, no year and no name in it. Not a topic label, not an emotion label,
not "teamwork matters", and **not what happened**: "What Man-deok asked for wasn't a prize but an exception to the law, and the king
granted that exception" is the wow's Reality half said again, a fact about this person only, and
the board built on it in 2026-09-11 had nothing to hand over at the closing — a listener could
repeat what happened and not what it meant. Three tests, in this order:

- **The name-erasure test.** Take the person, the place and the thing out of the sentence. What
  is left has to still be a sentence someone could say about their own life. "What Man-deok asked
  for was an exception to the law" leaves nothing; "The size of a modest-looking request is measured
  by the law standing behind it"
  stands. ("The more specific the story, the more universal" is the bridge, and the message is
  the sentence at the far end of it.)
- **The tomorrow test.** What does the viewer see differently, or do differently, tomorrow —
  the "so what" as a sentence, not a column beside it. The *Why today* cell explains this; the
  Message cell has to carry it on its own.
- **The wow-separation test.** Put the message next to its wow's Reality half. If they are the
  same sentence in two wordings, the message has not been written yet.

Three different messages, not three wordings; each rests on Verified rows already on the page,
and the row says which. **Each message cites the wow it is the so-what of** (`W#`, §The wow
first) — the message is what the viewer does with the belief gone, and a message with no wow
behind it is the fact-list page one step earlier. Two messages may share a wow when the research
holds only one real gap and two honest so-whats; the checker warns, and the pick shows whether
the second page is an episode or a rewording.

`check-research.js` reads the shape it can read (https://github.com/ttalkkaklab/social-flow/tree/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-09-11-message-delivery):
a Message cell whose final predicate is in the past tense (e.g. Korean `냈다` · `했어요` · `였습니다`) is a fact
and fails; one carrying an Arabic digit fails; one carrying the first word of its direction's
*Hero / stake* cell (e.g. `김만덕` → `만덕`) fails the name-erasure test. What it cannot read — whether
the sentence means anything — is the §2.2 pick's and the narration read's.

### The topic, cut from the message

Each direction row (D1–D3) cites its message (`M1`–`M3`, one message per direction — two
rows on one message leave a message with no episode, and the checker rejects that) and
writes the **topic** — the concrete subject this episode is about, the event, the mechanism or
the person that will deliver that message, in one sentence with the question it answers. The
hook form, engine and hero are chosen for that topic. The candidate page carries the message
verbatim under its title and its Topic item names the subject; at §4 the message becomes
`COMPREHENSION.takeaway` and `STORY.thesis`, and the topic becomes `COMPREHENSION.question`.

### A topic is never a report of ignorance

"X cannot be known", "we still don't know X", "X remains a mystery" are not topics — an episode
built on one has nothing to hand over at the closing, and the viewer who stayed for the answer
is told there is none (reviewer P0-14 is the same take-back one item later). The mystery may
open the hook — that is where `intrigue` lives — but the message and the topic name what the
evidence **does** establish: what changed, what it did to people, what the viewer can do with
it. Roswell is not "we still don't know what fell"; it is "when the explanation changes, what do
people end up believing?", which the record answers.

`check-research.js --direction` (and the close) rejects a message or direction sentence
that ends on ignorance — the Korean predicate forms `알 수 없다/없어요/없습니다` (cannot be known), `알 길이 없다` (no way to know), `모른다/모릅니다/
몰라요/모르겠다/몰랐다` (don't know), `아무도 알지 못한다` (nobody knows), `밝혀지지/풀리지/알려지지/규명되지 않았다` (was never revealed/solved/determined),
`미스터리다/미스터리로 남았다` (remains a mystery), `수수께끼로 남았다` (remains a riddle), `미제로 남았다` (remains unsolved), and the English
`nobody knows`, `remains a mystery`, `we still don't know`, `we/they may never know`. Only those
endings — phrases like `아무도 모르게 옮겼다` ("moved without anyone knowing"), `아무도 모르는 곳` ("a place nobody knows"), `미스터리다운 매력` ("a mystery's charm"), `미제로 남기지
않으려` ("trying not to leave it unsolved") all carry the same words with a different job, and the checker lets them through. A
modifier ("after an unidentified object fell, the military changed its story") passes for the same reason,
its predicate sitting elsewhere — you still read the sentence for what it hands over. The reviewer's scenario mode raises
P0-15 on a candidate topic that is one of these, or that carries no message.

## Viewer engines — what the 95 bar actually scores

Read [retention-direction.md](retention-direction.md) §1 before drafting the three pages.
Use its expectation, early payment and causal-link tests within the seven items below.
After narration approval, §2 carries those decisions into the board and the production
handoff. A numeric score is an editorial judgment, not a forecast of viewer retention.

On the attended path the user is the judge of this stage; the reviewer reads it only on the
unattended path, once, all three pages in one call (0.50.0). The 95 bar below is what that
read scores, and what you test each page against yourself before showing it. The thing it
scores is not wording (the page never ships) and not shot grammar (there are no shots yet). It scores whether a viewer would
**want the next beat** — since 2026-09-02, whether the seven items are all there and
each does its job — and, since 2026-09-09, whether the page's wow actually lands: a belief the
viewer holds, staged in the hook and overturned in the named Development item (§The wow first).

Four engines. A candidate names one as primary and may name one as secondary. The three
candidates on one topic take **three different primaries** — three wordings of the same
engine are three copies of one episode, which §2.1 already bans.

| Engine | Viewer feeling | Working looks like | Not working looks like | Craft |
|---|---|---|---|---|
| `curiosity` | "that's interesting — how?" | a specific, closable gap about a surprising fact, paradox, or identity, paid in installments | a topic announcement, a definition, "today we look at" | scenario-craft §5 |
| `fear` | "this could happen to me" | a threat and its clock on the table in the opening, plus a doable door later | a jump scare saved for the end, or a threat with no step the viewer can take | scenario-craft §4 |
| `intrigue` | "I need to know what happens" | an unresolved outcome or secret whose paying item is named | a teaser with no named payer, or an opening that states the answer and then has nothing left to pay | scenario-craft §5 ledger · hookForm `gap`/`secret` |
| `comedy` | "wait — that broke the pattern" | a pattern the body sets, a punchline that breaks it last | "funny" as an adjective, a joke explained in the next sentence | scenario-craft §6 |

`curiosity` and `intrigue` are not the same engine. Curiosity is an intellectual gap
("how does this even work"). Intrigue is an open outcome ("did it, or didn't it" / "who" /
"will it hold"). A number-hook is usually curiosity; a secret-hook is usually intrigue.

Empathy and awe may ride as a secondary. They are not a fifth primary — a candidate whose
only move is "that's me" or "wow" with none of the four still fails P0-10.

**Stuffing all four weakly is a defect, not a strategy.** The kitchen-sink candidate
scores near zero on the mix axis. One working primary beats four named ones.

`hookType` on the later board stays `fear` · `empathy` · `curiosity` · `spoiler`. Comedy
and intrigue do not become new `hookType` values — a comedy candidate usually rides
`curiosity` or `empathy` on the cover; an intrigue candidate rides `curiosity` with
`hookForm:"secret"` or `"gap"`. The engine is a scenario-stage field; the cover tags are
still the four opening strategies.

## The three-candidate loop (storyboard §2.2 · autoproduce gate 6a)

Runs after `check-research.js --direction` exits 0, before `Chosen:` is written, on both
formats. Channels that skip research skip this whole stage with the three-direction pick.

### Write

For each of the three direction rows, write
`storyboard/candidates/d<n>.md` from the template below — the message verbatim under the
title, the wow line under it (Belief → Reality, its claim, its type and where it lands), then
the seven items, in order, on every candidate. Frontmatter carries `direction`, `message`
(the `M#` it carries), `wow` (the `W#`), `wow_lands` (the Development item where the reversal is first
said plainly), `engine_primary`, `engine_secondary` (or `none`), `score` and `p0` (empty until
the first read), `round: 0`. Each item is a
paragraph (Development #3 is a numbered list of its cases); on long-form the Development paragraphs run
longer, they do not multiply.

**Write the page in the words the narration will use.** The Topic line and Hook become spoken narration. Use the profile's audience knowledge
and voice (korean-style §Eye level), keeping natural adult words and precise terminology.
The audience should follow the Topic sentence without an unseen explanation. A necessary
term unfamiliar to that audience comes with a brief accurate explanation
on the page too, because that is where `COMPREHENSION.terms` is decided later. Check the words on each page before showing it — storyboard §2.2's command, which reads only
the E findings out of `check-style.py --surface narration --json candidates/d<n>.md`. The
other rules belong to the spoken sentences at §4.5, not to a page of headings and notes.

### Score

**Attended (storyboard):** no reviewer reads the candidates — the user picks from the three
full pages, and the narration reads (storyboard §4.4 · §4.5) catch a story that does not
carry. Before showing a page, test it yourself against the engine and shape rules below:
does the hook stage the belief and withhold the reversal, does the item named in `wow_lands` say
the reversal plainly and sit at the curve's maximum, would the profile §1 viewer actually hold
the Belief half and say "Really?" at the Reality half (§The wow first),
does Development #1 open on the false answer when the research holds
one, does the feel curve dip, is each Development's last sentence one you would cut on, and is the
staging half a step off what the viewer would have guessed rather than a whole step into
something that has to be explained before it lands (scenario-craft §13). Frontmatter
`score` and `p0` stay empty on this path; `round: 0`.

**Unattended (autoproduce):** delegate **all three pages in one call** to
`storyboard-reviewer` scenario mode — the three candidate paths, `research.md`,
`profile.md`, `scenario-craft.md`, this file, and each page's claimed primary. It judges
the three in one context and returns one tail per page:

```
STORYBOARD_REVIEW: mode=scenario candidate=d<n> score=NN p0=N primary=<engine> secondary=<engine|none>
```

Stamp `score`, `p0`, `round` on each file's frontmatter. Prefer starting §4 from a page that
has been read on this path; a missing read is `not_reviewed`, not a stop.

### Re-read (unattended only)

There is one re-read, not a loop. If no page is at `score ≥ 95` with `p0 = 0`, apply the
findings to the best page, P0 first, and delegate that one page again — the second and last
call. Still short: continue with the best justified page and report the remaining findings;
a score does not drop a topic. Do not rephrase a page into a fourth candidate,
and do not read the same page a third time. (0.50.0 — the per-candidate loop of 0.49 ran up
to fifteen reads an episode at two million tokens each, measured, and the human pick on the
attended path made most of them redundant.)

A read that comes back `p0 > 0` is a finding to repair, whatever the score.

### Pick

**Show the three pages in full first** — for each candidate, its message, its wow line
(Belief → Reality, and the item it lands in), then the seven items as written (the
opening, three developments, earned resolution and optional CTA decision) and its engine. A
one-line option is not what gets approved; the wow and the seven items are. Then the choice.

- **Storyboard / human-invocation autoproduce:** AskUserQuestion. The option label carries
  the topic and the engine; the option description carries the Reality half of the wow, so the
  user compares three reversals, not three topics. Recommended is the page whose wow you would
  say at lunch and whose engine you can point at in its own sentences, first in the list.
- **Unattended autoproduce:** take the highest at 95 with `p0 = 0`; when none reaches it, take
  the best justified page and report its findings with the board. A score below the bar is a
  note, not a reason to drop the topic.

Write `Chosen: D# (<YYYY-MM-DD>)` into `research.md` §Directions, copy the winner to
`storyboard/scenario.md` (keep the candidate files — they are the audit of the other
two), then §2.3 additional research on that direction only. Unchosen candidates never
become a claim or a caption.

### After extra research

If §2.3 turns up a fact that breaks an item, a false answer, or a promise on the winner,
edit `scenario.md` yourself and freeze. No reviewer reads the page again — storyboard §4.4
reads the narration it becomes.

Stamp `frozen:` when §4 opens. §4.4's narration read-through and §4.5's vocabulary read are
the two reviewer loops, and they read the board this page became; the board reads of 0.49
are not called any more.

## What the page carries — the seven items

Every candidate, on both formats, is the same seven items in this order (user directive,
2026-09-02). The order is the episode's order on a short and on `story`; `answer-first`
pulls Development #2 forward (the item-to-beat map below). Each item's header carries a feel sign
(scenario-craft §12), the engines sit in the frontmatter, and nothing else goes on the
page — no shot numbers, no camera, no prompts, no character counts (those are §4's, and
writing them here is what turns a scenario into a second board).

**The sign is read off the item, never copied from a template.** Write the sign and the
feeling next to it (`−2 · dread`, `+2 · relief`), and check the chart before scoring: the
minimum sits before the burst — usually the darkest beat inside Development #1, deeper than the hook
— and the maximum sits on Development #2 or Development #3, with Closing and CTA holding that height. A
page whose signs run −2 · −1 · +1 · +1 · +2 · +2 with the peak on the question is the
straight climb §12 names as the least-read shape; on the first test run (2026-09-02) three
of five pages carried exactly that row, and the reviewer scored the curve axis 7–9 of 15.
The promise must leave necessary developments for the body. It may concern the historical
event itself; inventing a modern connection to prolong it is not a solution.

| # | Item (legacy heading) | What goes in it |
|---|---|---|
| 1 | **Topic** (`주제`) | The subject cut from the page's message — what this episode is about and the question it answers, one sentence in the actual audience's natural vocabulary (korean-style §Eye level). Not a topic label ("the Roswell incident"), and never a report of ignorance ("we still don't know what fell") — the sentence names what the evidence establishes ("Why did the military change its statement — and what do people believe when a story changes?"). `COMPREHENSION.question` is cut from this line; `takeaway` from the message (§Messages first). |
| 2 | **Hook** (`훅`) | A dramatised scene that pulls the viewer in — a person at that moment, a "what if that day …" the viewer can picture — and it puts the viewer inside the wow's Belief half (§The wow first: the type's third column says what to stage). Its first spoken sentence names what is at stake before anything is asked; it ends on the promise — what the viewer will know by the end — and withholds the Reality half unless the page is the result-first shape. It may invent a scene. It may not invent a fact (below). Where the belief can be put in someone else's mouth — "people call it a modest wish, yet…" — do it here or in Development #1: a stated belief the close overturns is heard as a turn, an unstated one as a lecture (Save the Cat's *theme stated*; `STORY.themeStated` on the board, optional). |
| 3 | **Development #1** (`전개 #1`) | What actually happened — the real event behind the hook, told as an account (who · when · what), every fact on a `research.md` row. Where the research holds an answer most viewers would guess first, this item opens on it and takes it apart (scenario-craft §11) — the Belief half spoken and taken seriously before it goes. |
| 4 | **Development #2** (`전개 #2`) | The next necessary evidence, choice or consequence that changes understanding. A modern bridge is optional. On answer-first this supplies the early result and names its subject directly. |
| 5 | **Development #3** (`전개 #3`) | Develop or test the answer with evidence, action or a limit. Use sourced modern cases only when they serve this content; no minimum case count. |
| — | *(the landing)* | One of Development #1–#3 is `wow_lands`: the reversal said plainly in its last sentence, on its claim, the feel curve's maximum on its header. Whatever follows it is the cost, the limit and what changes now. |
| 6 | **Closing** (`마무리`) | The earned resolution as a picture and a line: the "ever since that day" frame — where the world stands after the reversal — and over it the page's Message sentence in the narration's words, heard once, last (§The wow first · §The message). Not a summary, not a moral, not the reversal said again, not the picture described in words. State limits honestly. Do not outsource the answer to a generic opinion question. Name the one forwardable thing here — the message line, or the reversal in one sentence when the line is too general to pass on; §4 may write it into the closing shot's `shot.share` (optional on every format) and the message line into `STORY.thesis`; the story-v1 checker reports when no spoken group at or after the payoff carries it. |
| 7 | **CTA** | Optional. Omit this row or write an ask if it serves the episode. Wording, position, speech and share metadata are editorial choices, not checks. |

### The hook may invent a scene, not a fact

"Dramatized staging" is licence to stage — a person waking, a hand on the jar, a "what if that day …" the
viewer can picture. It is not licence to add a name, a year, a figure or a quote that has
no row in `research.md`. Anything factual inside the hook either has a row or is marked as
hypothetical in the sentence itself ("what if", "suppose …"). §4 writes the staging on the
cover's `shot.info` (e.g. `Staging — Development #1 supplies the fact`, or legacy `연출 — 전개 #1 이 사실을 댄다`) so copy mode reads a dramatised opening
rather than an unsourced claim, and Development #1's first sentence is where the fact lands.

### The cases in Development #3 exist before the pick

When a candidate uses modern cases, source them before the pick and connect each to the
main content. A candidate may use none. Raise the winner's used claims to Verified rows
at §2.3; unused cases never become a claim or caption.

### The seven items onto the board (§4 reads this)

| Item | Short (`hook → drip → cta`) | Long-form `answer-first` (the default) | Long-form `story` |
|---|---|---|---|
| Hook | `hook` — the cover, 1 shot | cover + `hooking` | cover + `hooking` |
| Development #1 | `drip`, 1–2 shots | `body` | `body` |
| Development #2 | `drip`, 1 shot | `result` — the present answer plays before the body | `turn` |
| Development #3 | `drip`, 1–2 shots — where the held answer is first complete, or where the answer the cover already stated meets its hardest test | `body` | `result` |
| Closing + optional CTA | Narrative ending; optional `cta` label and share metadata | Same | Same |

A short usually lands around 4–7 shots by this map; the story decides. Long-form keeps the arc
storyboard §2.3 picked (scenes-schema §playback order): unfinished-sentence material is
`story`, where Development #2 is the turn; everything else is `answer-first`, where Development #2's present
answer is the result shown before the body. `COMPREHENSION.question` is the specific question
the episode answers, historical or present-day. A short candidate picks where its reveal
sits, and its Hook item says which of the two it took. Held is the default: the last drip is
the first place the answer is complete (scenes-schema §playback order), and a question the
historical fact already answers puts that moment at Development #1. Stated up front is the other
legal shape — the hook says the result and the Development rows spend their time on why it is true,
what it cost and where it breaks. Take it when the fact itself is the surprise and the
reason is worth three items; the price is the finish, which no longer has a reveal to land
on, so Development #3 has to carry the hardest test instead. A cover that states the answer and
leaves the body nothing to develop is the intrigue row's failure case, not this shape. On
long-form, how Development #1's investigation is laid out inside (curiosity loop · problem stack
· …) is the one thing storyboard §2.5 still asks.

## Template

> Note: `check-scenario.js` parses legacy Korean enum values (`wow_type`, `wow_lands`, `anchors.cta: 없음`) and the seven Korean section headings (`주제`, `훅`, `전개 #1–#3`, `마무리`, `CTA`) shown below.

```markdown
---
channel: <slug>
topic: <slug>
direction: D1
message: M1
wow: W1
wow_type: 반전             # legacy enum: 반전 (reversal) | 숫자 (number) | 숨은 원인 (hidden cause) | 정체 (identity) | 규모 (scale) | 내 일 (personal)
wow_belief: "<the viewer belief>"
wow_truth: "<the supported reversal (#N)>"
wow_lands: "전개 #2"        # legacy value: 전개 #1 | 전개 #2 | 전개 #3 (Development #1–#3); quote the #
engine_primary: <curiosity | fear | intrigue | comedy>
engine_secondary: <curiosity | fear | intrigue | comedy | none>
reveal: held               # held | spoiler
anchors:
  hook_first: "<first spoken sentence>"
  closing_line: "<earned closing sentence>"
  forwardable: "<one thing a viewer can pass on>"
  cta: 없음                 # 없음 (none) | an optional ask
claims: [1, 2, 3]          # Verified row numbers used by this page
structure: <short: hook-drip-cta | long-form: the arc + the shape Development #1 rides inside>
arc: <short: n/a | long-form: answer-first | story>
score:
p0:
round: 0
frozen:                     # stamped on entering §4, on scenario.md only
---

# <topic> — Scenario D1

**Message.** <the M1 sentence, verbatim from research.md §Messages>
**Wow.** Belief: <what the viewer walks in believing> → Reality: <what the evidence shows, claim #N> · <type> · lands Development #<n>
**Engine.** primary <…> · secondary <…>

## 주제
<!-- Topic: one sentence including its question; no ignorance ending. -->
<the subject cut from the message — what the episode is about and the question it answers,
one sentence in the viewer's words; never "nobody knows…">

## 훅 — feel <s> · <feeling>
<!-- Hook: include anchors.hook_first and the promise. Withhold wow_truth when reveal=held. -->
<the dramatised scene — the viewer inside the Belief half. First spoken sentence verbatim:
"…". Ends on the promise — and the promise reaches the present: what the viewer will know
about now, not only what happened. The Reality half is not said here.>

## 전개 #1 — feel <s> · <feeling>
<!-- Development #1: cite claims #N. Open on the false answer when available. At wow_lands, end on the plain reversal and put the feel maximum here. -->
<what actually happened — who · when · what, on claims #N. The false answer set up and
taken apart, when the research holds one. Its darkest beat is usually the curve's minimum.
When this is `wow_lands`, its last sentence is the reversal, said plainly.>

## 전개 #2 — feel <s> · <feeling>
<!-- Development #2: cite claims #N. At wow_lands, end on the plain reversal and put the feel maximum here. -->
<the next necessary evidence, choice or consequence, on claims #N — a modern bridge only if
the story needs one (item 4 above)>

## 전개 #3 — feel <s> · <feeling>
<!-- Development #3: cite claims #N. Number the cases when used. At wow_lands, end on the plain reversal and put the feel maximum here. -->
<the item that pays the promise or lands the wow — cases (1–3, each on a row) only when
cases are the evidence>

## 마무리 — feel <s> · <feeling>
<!-- Closing: one after-the-change picture; include anchors.closing_line and anchors.forwardable verbatim. -->
<the "ever since that day" picture — where the world stands after the reversal, one sentence>
<the message line, verbatim — the **Message.** sentence in the narration's words, heard last: "…">
<forwardable — that line, or the reversal in one sentence, verbatim: "…">

## CTA — feel <s> · <feeling>
<!-- Optional section; no required wording, reason or position. -->
<none + reason, or the optional relevant ask verbatim after the resolution>
```

### Machine check

Run `node check-scenario.js candidates/` before showing or scoring the three pages;
P0 findings must be zero. Use `node check-scenario.js scenario.md` after the pick
and freeze. `--json` returns `{files, violations, warnings, findings}`; findings carry
`level` (`bad` or `warn`), `where` and `what` (S1–S12). Exit codes are 0 (no P0),
1 (P0) and 3 (input error). `--selftest` exercises passing and failing fixtures.

The seven level-two headings above, in order, are the suggested shape; another readable
outline is allowed. Replace `<s>` with a
signed integer from −3 to +3 and `<feeling>` with the feeling. Quote scalar values that
contain `#` (especially `wow_lands` and claim citations) or YAML punctuation; use
the `anchors` mapping and a numeric inline `claims` array. Multiline strings may
use quoted continuation, `>` or `|`; other YAML structures are not supported.

S1–S4 and S6–S11 reject missing schema, broken research references, missing
anchors and board-level material. S5 warns about unreadable or misplaced feel
values and monotone rises. S12 warns on short-form character bands (spaces count):
Hook 60, Development #1 130, #2 150, #3 150, Closing 100, CTA 40. Long-form turns the bands
off (resolved board format, otherwise `arc: answer-first|story` before a board).
S12 warns on a missing frozen stamp beside scenes.js (provenance, not a stop); a chosen
direction that differs from research.md's `Chosen:` line is still reported as a violation.
S13 in check-scenes starts as a warning, comparing the cover first narration
sentence (`sub`, falling back to `tts`), last narrated non-outro shot, its `shot.share`
and spoiler flag against the anchors. Legacy scenarios without anchors skip S13.
The checker reads and compares only; scenes.js is still the sole production source.

## What it does not do

It does not approve wording — §7 is where sentences get read, and the reviewer's scenario
mode scores the engines and the shape, not the phrasing. It does not replace `research.md`:
the facts stay there, and every claim this page leans on has a row in that table. And it
does not become a second board — a page that names shots, cameras, prompts, BGM/SFX cues,
timed effects, LUFS, BPM or ducking values is S10, and the fix is to move those values to the
shot-level `sound` plan in `scenes.js`, not to keep two copies in sync.
