# Story, Synopsis & Opening Directives

> Canonical domain directives extracted from [CLAUDE.md](../../CLAUDE.md). Precedence: later-dated directive wins.

## Contents

- [Plan the five story stages before prose (owner directive, 2026-12-09)](#plan-the-five-story-stages-before-prose-owner-directive-2026-12-09)
- [Show the five stages and beat sheet (owner directive, 2026-12-08)](#show-the-five-stages-and-beat-sheet-owner-directive-2026-12-08)
- [Researched story material and tension (user directive, 2026-11-14)](#researched-story-material-and-tension-user-directive-2026-11-14)
- [Synopsis reality check (user directive, 2026-11-22)](#synopsis-reality-check-user-directive-2026-11-22)
- [Story language (user directive, 2026-11-18)](#story-language-user-directive-2026-11-18)
- [Episode anticipation (user directive, 2026-11-16)](#episode-anticipation-user-directive-2026-11-16)
- [Hook and rewind (user directive, 2026-11-17)](#hook-and-rewind-user-directive-2026-11-17)
- [What the viewer can follow (user directive, 2026-12-03)](#what-the-viewer-can-follow-user-directive-2026-12-03)
- [Promise and proof (user directive, 2026-11-18)](#promise-and-proof-user-directive-2026-11-18)
- [Opening by format and platform (user directive, 2026-11-18)](#opening-by-format-and-platform-user-directive-2026-11-18)
- [Primary hook and three-second opening review (user directive, 2026-11-25)](#primary-hook-and-three-second-opening-review-user-directive-2026-11-25)
- [Hook factors for short and long stories (user directive, 2026-12-01)](#hook-factors-for-short-and-long-stories-user-directive-2026-12-01)
- [Dramatic pressure and payoff (user directive, 2026-11-20)](#dramatic-pressure-and-payoff-user-directive-2026-11-20)
- [Clichés as story material (user directive, 2026-11-18)](#clichés-as-story-material-user-directive-2026-11-18)

## Plan the five story stages before prose (owner directive, 2026-12-09)

Before writing a story, fill in the protagonist’s lack, goal, obstacle, choice and change for that candidate. Save the selected episode plan before its synopsis. Display the properties at the top of the Story tab. See the [writer handoff](../../skills/story/synopsis-handoff.md#plan-before-drafting).

## Show the five stages and beat sheet (owner directive, 2026-12-08)

Present each authored or rewritten synopsis with the five answers, their supporting passages, the cost of the choice and the ordered beat sheet. Use the [synopsis handoff](../../skills/story/synopsis-handoff.md) for inline, episode, combined and unattended work. Each new story or storyboard completion binds the independent reading to the current revision and the performed evidence. Drafts and archival reads remain available.

## Researched story material and tension (user directive, 2026-11-14)

Before recommending a new story-led synopsis, read the existing real-event collection and
supplement missing decisions, consequences and counterexamples. Explicit research requests
include actual searches and opened sources; fiction is not an excuse to skip that request.
Follow `skills/storyboard/references/story-material-research.md`. Distinguish documented
events, disputed accounts and invented adaptation; search counts do not certify sufficiency.
Verify credentials in the MCP process, not only the shell. For Codex STDIO forward the name
`SERPAPI_API_KEY` in the relevant `mcp_servers.social-flow.env_vars` and test a fresh connection.

Carry costly choices, motivated secrets, competing claims and changing alliances from the
synopsis into acted scenes and visible storyboard evidence. Use `story-interest.md` as
guidance, without new score gates or compulsory twists. Synopsis-only requests stop at prose;
they do not create episode assets. Existing cast, calendar, narrator and ending rules hold.

## Synopsis reality check (user directive, 2026-11-22)

After writing or revising a synopsis, always run the
[synopsis reality check](../../skills/storyboard/references/synopsis-reality-check.md) before
delivery or scene development, including synopsis-only and unattended work. Verify the
facts and practical conditions the plot depends on for its place and period. Check invented
mechanisms against the established world. Apply corrections to the synopsis itself and
record the evidence and any remaining uncertainty. If a central event still depends on an
unverified assumption, keep the synopsis provisional and pause its downstream production.

## Story language (user directive, 2026-11-18)

Nothing said which language a story is written in, and every default and example was Korean.
The story language of a new episode is the one the user names for it, else the saved
`languages.speech`, else the language the channel already works in (its profile, cast voices
and earlier episodes), else the language of the request; nobody is asked. The first `story_sequence` takes it as `language`
and the board keeps it as `STORY.language` (a new episode board without the argument takes
the saved `speech`; a board that has one, or has shots, keeps its language and a different
value warns). Synopsis,
scenario, story text, summaries and lines use it, each character's `tts.language` is its
primary subtag, and prompts stay English. Untimed lines are timed in English, Chinese,
Japanese, Spanish, French, German, Vietnamese and Korean; only the Korean rate is measured,
so the others report `speechRate:"uncalibrated"` and run slow. These report; none refuses.
The review page's own menus are English and Korean. See
`skills/storyboard/references/review-localization.md`.

## Episode anticipation (user directive, 2026-11-16)

Every new or substantially revised synopsis and storyboard gets an authoring pass for
what makes the viewer want the next development. Apply
`skills/storyboard/references/episode-anticipation.md`: establish a specific promise,
change the viewer's expectation through consequential clues or attempts, pay the promise
inside the episode and show the recipient's response or changed behavior. A known outcome
can still hold a question about how it happens or what it costs. Quiet and factual work
uses discovery, application or consequence without invented conflict or withheld essentials.
Carry this progression from synopsis prose into acted scenes and shot evidence; metadata
and repeated hesitation do not count. This is the default writing process, not an automatic
review, score threshold, schema requirement or media approval. Standalone stories close
their central question; only explicit serials carry a question into another episode.

## Hook and rewind (user directive, 2026-11-17)

Support a channel's chosen series format of a provocative opening, immediate recipient
reaction, brief rewind with clear time orientation, enacted relationship context and one
catch-up into the continuing story. Follow `episode-anticipation.md` in the storyboard
references. Show why the event is surprising rather than merely calling a character strict.
The opening incident may precede its causes without revealing a held motive or confession.
Honor an explicitly requested time label as a scoped text exception; it does not authorize
dialogue subtitles. This is writing guidance, not an automatic score or generation gate.

## What the viewer can follow (user directive, 2026-12-03)

A board made in `learn_it` moved in time at seven scene joins on hard cuts, kept the reasons for
its choices in card fields and story sentences, and typed every line's length as its shot's
length minus 0.4 s. Its author had read 19% of the storyboard skill, and a cold reader lost the
thread at ten places. So a scene whose time differs from the scene before names what the viewer sees or
hears in `story_scene.timeCue`, and every story-first or shot-video board write prints the joins that move in
time, the transition each comes in on, and those with no cue (`scene.time` reaches no frame), and
names shot sentences that state a time the picture cannot show. The same writes print lines longer
than their shot by the syllable rate, typed line lengths under it, and shots whose action holds more
movement than their length by a rough verb and step count. A compound slugline
("같은 자리 · 바로 이어서") continues for the boundary review. The skill opens with what a viewer
needs before the model wiring, which moved to `references/scene-video-inputs.md`. Before
delivery one fresh reader retells the story from `check-story.js --sent`, which prints what the
video model is told for each shot with the lines, and the author repairs the action or line
where the retelling differs. The story tools keep no performance record, so on such a board
`check-story.js --text` reads each shot from that action and its lines, and `shot_prompt.start`
holds the picture a shot opens on. `check-scenes.js` folds advice that names its shot into one line
and passes an engine the registry plans. Each of these reports; none refuses, and the cold read
is one read, not a score. The context review stays on request. An exchange longer than one model
call stays one scene generated in parts (2026-12-03), and each part opens on the previous part's
closing state.

## Promise and proof (user directive, 2026-11-18)

Episode anticipation was written for acted stories; an episode that makes a claim (explainer,
tutorial, review, advertisement) had one sentence. Such an episode promises one result in the
viewer's words, says it aloud in the opening because nothing is drawn over video, and pays
with proof the viewer can check on screen: what went in is visible in what came out, in a
picture only this subject could give, held long enough to read. A spoken claim with neither
a picture nor a source comes out, unsourced numbers and absolutes included. The middle moves
from whether it works to its limit or cost, and the ending shows someone using the result;
an ask stays optional and names one action and the place the thing really is. Follow the
claim-led section of `episode-anticipation.md`. `sequence.question`/`payoff` hold the
viewer's doubt and the proof scene. Once the shots before it have lengths, every board write
prints when the first spoken line starts, and for a natively voiced line the silence its
shot's stored length holds. This reports and never refuses. It is writing guidance, not a score, a problem-beat requirement or a deadline for
the proof: on the one channel studied the earliest proof had the fewest views. Evidence and
its limits: [promise and proof study](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-18-promise-and-proof/README.md).

## Opening by format and platform (user directive, 2026-11-18)

Every new or substantially revised synopsis and storyboard plans its opening for the board's
format and the enabled SNS platforms, and the author chooses the best practice without asking.
Short-form posts one opening to every platform, built for the earliest published window (the
Reels skip rate, 3 s): the first frame shows the subject already changed or mid-action, a
spoken promise, when a line carries it, starts at once (inside the first second is the research's
inference; 3 s is the measured window) and is complete by about 3 s, and the line names
what the frame shows, since nothing is drawn over video. Per-platform first cuts are not made;
platforms differ in title, caption and cover, which carry the same promise. Long-form decides
the title and thumbnail first; the first 7 s confirm them and the next 20 s open a bigger
question (YouTube's Intro reads who is still watching at 30 s). The synopsis gives the opening
its own paragraph, `story_sequence` records it as `STORY.opening`, and every story-first board
write prints a reading of it against the format and platforms. Follow `skills/storyboard/references/opening-by-format.md`.
Evidence and its limits: [opening hooks study](https://github.com/ttalkkaklab/social-flow/tree/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-18-opening-hooks).

## Primary hook and three-second opening review (user directive, 2026-11-25)

Each new or substantially rewritten synopsis candidate and board carries one
[primary hook type](../../skills/storyboard/references/opening-hook-types.json). Carry the selected
scenario's ID into the board. A direct board chooses its type on the first sequence.
After authoring each synopsis and again on the board once its Blender staging sheets and real looks
are settled, give the audience's first three seconds to three independent host readers. Revise an above-ceiling
opening, with at most five revision rounds shared by both stages and all candidates.
Report the best valid version, its evidence and unresolved findings when the allowance
runs out. Follow the [opening review](../../skills/storyboard/references/opening-review.md)
for scoring, recovery and synopsis-only handoff.

## Hook factors for short and long stories (user directive, 2026-12-01)

At both authoring stages, use the [selected creative factors](../../skills/storyboard/references/hook-factor-authoring.md) for the episode's format. Carry them from the synopsis through the selected scenario into `STORY.hookFactors`. The eight factors can be combined with an existing primary hook. When the user requests a viewer-retention improvement loop, evaluate the full audience-facing material and revise to the stated target. Report editorial scores and measured viewing behavior with their own units.

## Dramatic pressure and payoff (user directive, 2026-11-20)

For a new or substantially revised story-led synopsis or board, use
[story-intensity](../../skills/story-intensity/SKILL.md) and
[story-catharsis](../../skills/story-catharsis/SKILL.md) during authoring. Choose pressure tied to
a concrete choice and use a payoff that answers the frustration the story actually raises.
Apply the devices in the synopsis and in observable setup, choices and outcomes in scenes
and shots. Respect the requested tone, established canon and factual evidence. Claim-led
and quiet work can use the uncertainty, proof or discovery already present. This pass uses
the existing story fields and does not add a write gate. Research:
[pressure cases](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-20-story-intensity/README.md) and
[payoff cases](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-20-story-catharsis/README.md).

## Clichés as story material (user directive, 2026-11-18)

Drama, comedy and romance episodes use researched clichés by default; every other type gets a
recommendation, and a cliché enters the story only when the user picks it. Romance has no video
type, so the saved type decides: `drama` and `comedy` apply, a `custom` type applies when its
detail names a drama, romance or comedy and no documentary, and a saved `production.clicheUse`
(`on` | `off`) overrides both. The author never reads the catalogue whole:
`skills/storyboard/references/cliches.js pick --need …` returns a few candidates for what the
story is missing (a reason to meet, an obstacle, a reveal). Character types are chosen at
casting, devices at the synopsis, staged moments, places and line patterns with the scenes. The
pick is moved half a step (who does it, what it costs, when, who knows) or played as it is.
`story_cliche` records each use, each recommendation (`offered`) or `none` with its reason in
`window.CLICHES`. A new episode board on an applying type reads undecided at every board write
until a decision is recorded, and the review page shows the record above the shots and on each scene.
Entries the research found criticised (contact without consent staged as romance, graphic
violence) are left out of candidates and warned about when recorded; a quoted line gives its
pattern, not its words; production-practice entries are never candidates; a repeat across the
channel's episodes is reported. Each of these reports. A call is refused only for input the
tool cannot use and for a cliché applied on a recommending type without `basis:"user"`
(`cliche_user_choice`), which the session never passes for a choice the user did not make.
`story_cliche` is the record's only writer: `storyboard_apply` leaves the record alone
(`cliche_record`) and keeps `PRODUCTION.clicheUse` as the episode snapshot gave it
(`cliche_choice_kept`). A type change for one episode, which the user may ask for, changes the
mode and is reported (`cliche_mode_changed`). A use a hand edit put in the story without the
user's pick is reported as `cliche_unpicked`.
This is writing guidance, not a score, a quota or an approval pause, and a cliché's name never
answers `necessity`. Follow `skills/storyboard/references/cliche-use.md`. Evidence and its
limits: [K-drama cliché survey](https://github.com/ttalkkaklab/social-flow/tree/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-18-kdrama-cliches).
