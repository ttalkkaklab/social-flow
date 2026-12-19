# 120 Audience-Only Psychological Sound Effects

An editing reference organized by **what the audience is waiting for and when their feeling shifts**. Each number covers one situation. Entries are editing ideas drawn from research and practitioner interviews, cited in each category.

Every sound in these tables goes on the audience-only SFX track. "Cut" and "leave dry" refer to that track. A "beat" is the brief gap before an actor answers or shifts expression. A drone is a sustained tone; a pulse is a short repeating tone; reverb tail is the decay after the source stops.

### Which moment to score

Whose expression or action is the viewer following? What did that character—or the audience—just learn? If you can state the difference between the before and after moments, look up the closest situation below.

| Choice in the same scene | Where the sound enters and exits |
|---|---|
| In EP01, before an arm-wrestling match, their locked hands stay still while Jinsu smiles with confidence | Leave the handshake dry. Pluck one warm string on the smile, and drop the ring before the start signal. |
| The match is still undecided, and the defender's wrist tilts for the first time | Swell a thin tremor as the wrist gives way, and drop it when the back of the hand hits the table. For the loser's reaction afterward, enter only when they look away from the winner. |
| A joke falls flat, and only the speaker misses it | Leave the punchline dry so the audience sees the listener's frozen face first. Test a short tone only when the speaker's smile finally drops. |
| Two people who haven't seen each other in years reconcile | Let breathing carry the beat while one hand is held out waiting. Only when the other takes it and exhales, add a soft resonance—or let that breath stand alone. |
| In an explainer video, two results from the same experiment appear on screen | Wait until the numbers land. If the gap is immediately obvious visually, leave the comparison dry. |

Once you have a selected cut, watch it muted first to read the faces and hands. Then listen to the dialogue and production sound. Loop the same section at the same playback level, toggling only the audience SFX track on and off. If the sound beats the laugh or gives away the winner before the hands move, shift the entry point. If the face and dialogue carry the turn more clearly on their own, cut the cue.

If you decide to score Jinsu's smile, record `decision:"use"` and the reason in the scene's `audienceSound`. Add `perspective:"Jinsu"`, `shift:"Smiles first while their locked hands stay still"`, and `exit:"Right before the start signal"` when helpful. If you leave the scene dry, record only `decision:"none"` and the reason.

### Choices practitioners actually made

- On *The Godfather*, Walter Murch had the elevated train outside the restaurant pass several times, louder each time, with the brakes shrieking sharpest right before Michael stands up. Coppola wanted music only after the shots. [Walter Murch interview](https://www.provideocoalition.com/aotc-murch-films/amp/)
- On *Sound of Metal*, Nicolas Becker placed microphones on the actor's body to record breath and movement, building the world Ruben hears. For the late silence, he stripped out even faint room noise so the audience stays in that moment with Ruben. [Nicolas Becker interview](https://www.latimes.com/entertainment-arts/awards/story/2021-01-12/sound-of-metal-sound-design-nicolas-becker)
- On *Challengers*, supervising sound editor Craig Berkey explained that they pulled back the crowd during the final tennis match so the audience stays locked on the actors' physical play. [Craig Berkey interview](https://www.thedailybeast.com/obsessed/challengers-how-that-epic-final-tennis-match-was-made)
- On *Inside Out 2*, sound designer Ren Klyce represented Riley's fondness for her friends and hockey with plucked strings. Repeating that sound builds the meaning that Riley sees herself positively. [Skywalker Sound interview with Ren Klyce](https://www.skysound.com/news/skywalker-sounds-ren-klyce-takes-us-inside-the-mind-of-inside-out-2/)

### Index by situation

| Feeling | Numbers | Feeling | Numbers |
|---|---:|---|---:|
| [Unease · something feels off](unease.md) | 001–010 | [Awkwardness · dry humor · satire](comedy.md) | 061–070 |
| [Waiting · time pressure](urgency.md) | 011–020 | [Flutter · intimacy · trust](intimacy.md) | 071–080 |
| [Suspicion · lies · mind games](suspicion.md) | 021–030 | [Loneliness · loss · longing](loss.md) | 081–090 |
| [Discovery · realization · twist](reveal.md) | 031–040 | [Memory · confusion · unreality](memory.md) | 091–100 |
| [Fear · shock · numbness](shock.md) | 041–050 | [Relief · reconciliation · recovery](relief.md) | 101–110 |
| [Humiliation · anger · resolve](resolve.md) | 051–060 | [Achievement · release · wonder](wonder.md) | 111–120 |

For an awkward line, case 063 attaches the sound to the speaker's own face freezing after the slip—not the listener's sideways glance. On the board, write `caseId:"063"`, `trigger:"Their own smile freezes"`, and `intent:"Share the speaker's embarrassment"`. If the face alone reads clearly, skip the sound.

When briefing a music model, describe the sound's motion rather than naming an instrument. For someone hesitating with a bill in hand, write: "When the hand stops, a single low tone swells slowly; when the bill goes into the pocket, it sinks away." Specify whether pitch should move and how soft the attack should be. Naming an instrument often brings back a solo melody even on a short prompt. When reviewing the render, if the bill sound seems to double or a melody grabs attention ahead of Minsu's face, pick another slice. If the scene plays better dry, set it to `none`.
