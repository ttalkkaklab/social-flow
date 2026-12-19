# Worked cut · The visitor

This synthetic example specifies intended behavior for [009](blueprint.md). All times are illustrative. The selected clip supplies the dialogue. Do not generate literal footsteps or dialogue in the score.

| Shot and time in cut | Director's feel | Director's info | Protected sound |
| --- | --- | --- | --- |
| s0001 · 0–4 s | Routine, then alert | The listener and viewer hear a latch at 3.4 s | Latch |
| s0002 · 4–8 s | Uncertainty, then recognition | Both recognize the visitor at 6.2 s | “It's you” at 6.5–7.4 s |
| s0003 · 8–12 s | Relief | The visitor puts down a familiar instrument case | Exhale at 8.3 s, clasp at 10.7 s |

## Shared discovery

Keep s0001 and s0002 dry. Test silence against one restrained release after the exhale. With scene 1 containing s0001–s0003, the **existing** spot input could be:

```json
{
  "scenes": [1],
  "id": "release",
  "decision": "score",
  "cue": "return",
  "perspective": "The waiting listener",
  "audienceChange": "Let recognition settle into relief after the breath.",
  "reason": "The long tone connects the listener to the case without warning of the visitor.",
  "trigger": "Enter after the exhale and clear the clasp.",
  "start": {"shotId":"s0003","atSeconds":0.5},
  "end": {"shotId":"s0003","atSeconds":2.6},
  "sourceStartSeconds": 12,
  "fadeInSeconds": 0.15,
  "fadeOutSeconds": 0.3,
  "gain": [{"atSeconds":0,"gainDb":-3},{"atSeconds":0.7,"gainDb":0}]
}
```

Assume the excerpt was auditioned at 12 s and extends past 14.1 s. The external music plays from 8.5 to 10.6 s. It never covers the question. The gain reaches unity at 9.2 s. Compare with dry before committing. A held tone that adds nothing loses to the dry version.

For a new underscore, the author could supply the following direction. Keep story names and exact speech in the local trace.

```json
{
  "mood": "Quiet relief without triumph",
  "instruments": "A muted viola pair sustaining an open fifth",
  "tempo": "Free time with very slow harmonic changes",
  "shape": "Begin with a soft held interval, keep it level, then let it thin into a short natural decay",
  "dialogueSpace": "Soft attacks, long even sustains and no rhythmic accents"
}
```

## Change one variable

Keep the target feeling. Change only the discovery order in s0002. A viewer who recognizes the visitor at 4.4 s, ahead of the listener, can hear the returning motif at that point. Someone who must discover the visitor with the listener cannot. If the picture shows no identifying cue at 4.4 s, record the discrepancy and revisit the shot before treating that time as observed. Never automatically turn a changed note into a paid generation.

## Failure probes

- Delay the exhale to 9.1 s without changing the shot ID. The earlier entry is stale even if the span still fits.
- Replace s0003 with a 2.4 s trim. Reject the old 2.6 s end instead of clipping it silently.
- Move the clasp inside the passage. Check it against the actual cue, even when it is absent from narration.
- Move the source offset to a phrase that quotes the visitor motif prematurely. Identical file bytes do not preserve the original audition.
- Replace the external cue with none. The exhale and clasp must still be audible. If music remains in the video itself, report it separately.

## Continuous alternative across cuts

If the director wants anticipation from the start, test a single continuous span over the same three shots. A neutral pulse must not identify the visitor. Let it stop at recognition, keep the question clear and let a warm interval emerge after the breath. One precomposed excerpt must supply these changes.

For a concrete cross-scene fixture put each shot in its own consecutive scene, with cuts at 4 and 8 s. Start music at 1 s in s0001, end at 2.6 s in s0003, use source offset 12 s and one uninterrupted gain envelope. The 9.6 s span plays file positions 12–21.6 s. At the cuts it passes 15 and 19 s. Recognition at 6.2 s maps to source 17.2 s. Start reducing gain at span time 5.2 s, reach −4 dB at 5.4 s and hold through 6.4 s. Recover after the exhale at span time 7.3 s. Compare against the actual ducked mix. No per-shot reset, intro or crossfade. If the pulse reveals identity, revert to the dry opening.

Separate return fixture: five consecutive one-second scenes at 24 fps. One theme plays [0,3) from offset 0. Scene 4 is none. A second span plays [4,5) from offset 12 using the same theme. Set fades to zero in this clock fixture. Check for audible clicks separately in production.
