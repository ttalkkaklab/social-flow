# Independent director review

The director awarded **98/100 with zero critical defects** on 00be944f. The target was 95.

| Criterion | Score | Director’s verification |
|---|---:|---|
| Choose all ten effects | 20/20 | All ten choices passed through the public scene and part schemas. The manual and automatic workflows explain who owns each join and how to direct the two pictures and their sound. |
| Execute the chosen edit | 23/25 | The final edit planner retained all ten choices. On a 0.25-second J-cut, a bell at 0.08 seconds passed, a bell at 0.249999 seconds raised a sub-frame warning and a bell at 0.6 seconds failed. Two points were deducted for ambiguous natural-language sound descriptions. |
| Challenge the join | 20/20 | In a copy of EP02, changing S8 shot s0321 to conceal the petition changed S7's outgoing revision and its displayed incoming picture. The packet includes both sides of the edit and incoming part joins. |
| Regression evidence | 10/10 | Coverage includes public authoring, handoff, review invalidation, provenance and final assembly. The director reran two regression cases. |
| Objective gate | 25/25 | The server build and all 1,661 tests passed. The director independently reran the 39-skill lint, 137 format mirrors and scene self-test. |

**Remaining limitation.** At a valid onset of 0.08 seconds, the sound checker accepted “The guard closes the door without making a sound.” It rejected “The dog barks, then the guard closes the door.” A single audible event such as “A bell rings.” passed. The plan records the requested onset. Playback review determines when the sound in the actual take is heard.

**Episode check.** The refreshed EP02 page displayed an exit on all 15 authored scene headings and all 15 scene navigation links. Twelve scenes use a straight cut, two use a black dip and one uses a dissolve. Scene 4's written one-second black hold still requires an explicitly timed picture and sound beat. The editor's default dip fades each side for up to 0.30 seconds and inserts no hold. The episode storyboard source remained unchanged. This check did not render a new episode movie.

ASTRA_LOOP_RESULT: score=98 verdict=PASS p0=0 iter=16
