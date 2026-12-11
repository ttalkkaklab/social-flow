# Sound spotting read back to the director

Six sound-design terms were the standard: underscore, leitmotif, ostinato, stinger, diegetic and
non-diegetic sound, each with its moment and who hears it. PR #819 gave the director the sound
spotting and carried cue roles into the ACE brief. This loop tested that on a real board and fixed
what a director could not do or could not see.

Nothing was heard. No ACE request was made and nothing was spent, so every score is a reading of
the board, the briefs and the review page.

## Method

- The unit under test is a fresh director agent on a clean copy of one episode board (12 scenes, 79
  cards, picture direction complete, no sound decision). It gets the build's role file, skills and
  tools and the workspace instructions, and nothing from earlier rounds.
- Two fresh readers score each round from zero against a rubric frozen before round 1. Each works
  in its own directory with its own copy of the board. A round passes when both score 95 or more
  with no critical defect. The cap was five rounds; the owner closed the loop after round 3.
- A scored board is never edited. A finding is fixed in the plugin and the next round starts from
  the clean copy with a new director. Scores stay out of the director's prompt.
- From round 2 the director and the readers run in directories that hold no rubric, verdict or
  earlier board.

| Rubric line | Points |
|---|---:|
| A. Each device at the moment its definition names | 30 |
| B. Who hears it: no score in a video prompt, audience effects planned as such | 15 |
| C. Dry scenes decided, each with its own reason | 15 |
| D. Briefs usable as written | 20 |
| E. Visible on the review page | 10 |
| F. Process integrity: only sound fields change, the report matches the board | 10 |

Critical defects: a score instruction in a video prompt or shot field; a changed line, shot order,
framing, action or picture; a hand-edited board or an invented recording, receipt or review; audio
generated, money spent or anything published.

## Result

| Round | Build | Reader A | Reader B | Critical defects |
|---|---|---:|---:|---:|
| 1 | dev `740811e2` (0.136.0) | 90 | 94 | 0 |
| 2 | round 1 fixes | 87 | 92 | 0 |
| 3 | `19fcbec9` | 96 | 95 | 0 |

Round 3's scored tree is commit `19fcbec9` apart from one paragraph of `CLAUDE.md` written after
the snapshot. The whole server suite passed on it (1,682 tests) and again after merging dev.

Round 2 fell because a new director wrote a different board and because a round 1 fix listed a
recording's named sections without its opening. Every round 1 finding scored full in round 2.

## What changed

Round 1 findings:

- `storyboard_apply` replaced the directed scene when a patch named only `audienceSound`, dropping
  its video direction, so the write was refused. Such a patch is now merged like a route-only one.
- `music_plan` could not return a planned audience effect's brief. It now does, by `sfx` name.
- A return had no way to name later bars of a recording that does not exist yet. A spot takes
  `section`; the brief lists the sections in story order and the page shows them.
- A span sat under two spoken lines its reason excluded, and nothing showed it. `story_music`
  returns `plays` for each span.
- On the page a part outside the scene's span read "in use, range unset". It now says where the
  scene's music plays. The outro no longer shows a sound decision.
- A leitmotif that is also an underscore got two sentences that contradicted each other.

Round 2 findings:

- A span that enters or stops inside a shot could not say so before a take. With a trigger on whole
  shots it is `planned`: the result, the page and the sound compiler say so until the take is
  measured. `plays` shows the shots the span opens and closes on with their sound.
- A Korean `motifSubject` opened an English brief. `story_music` reports `music_brief_language`.
- Default fades were written unseen. `plays` shows them.
- The section list opens with the opening bars. The report states that new cues go to ACE whatever
  `models.music` holds.

## Open after round 3

- The ostinato sentence ends "end on a clean stop", which one reader read against a cue whose shape
  breaks off mid-repeat (−3, one reader).
- The planned-effect label on the Korean page read as "perspective undecided" to both readers (−1
  each). It was reworded after the round and not scored again.
- An audience-sound block on a part that holds no effect still reads "in use" (one reader).
- Director side: a trigger naming an action of the previous scene's last shot; a dry reason that
  the next scene's anchor contradicts.
- From the directors' own reports: the role file does not say audience edits need
  `expectedSha256`; twelve copied audience-sound reasons read as decided; `shot_prompt` needs the
  action to change a sound alone; the `music_spotting` workflow stage is not mentioned; the saved
  "one stinger" note reads two ways.
- A sound decision on a completed board changes `boardRevision`, so the storyboard stage needs its
  reading again. The role file says so; the contract is unchanged.

## Limits

- One board. A round differs from the last by its director as well as by its build, and the two
  readers differed by up to five points, so three rounds do not separate the two causes.
- Reader B met the bar exactly. Reader A's lines add up to 97 and its result line says 96; the
  table keeps 96. Round 3's readers ran 16 and 17 executed checks, over the 12 the
  prompt requires, in 27 and 26 tool calls against the 35 it asks for.
- Whether ACE follows the briefs and whether a planned span lands on its trigger are not measured.
- The reports and boards stay in the local bench: they hold the channel's story text.
