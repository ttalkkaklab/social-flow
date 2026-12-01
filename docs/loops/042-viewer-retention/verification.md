# Viewer retention verification

Two pairs of fresh independent host readers assessed four audience-facing texts. Within each pair, one reader saw the short synopsis and the long board. The other saw the short board and the long synopsis. Each reader saw a subject only once. They received the scoring items, the playback condition and the relevant text. They had no access to production intent, factor IDs, earlier scores or the target. Each artifact has one independent assessment per round. The [rubric](loop.md) was fixed before the first assessment.

| Format and audience text | First round | Revised | Revised subscores, in rubric order |
|---|---:|---:|---|
| Muted shopping feed, [synopsis](examples/short-synopsis.md) | 96 | 98 | 20, 19, 20, 19, 20 |
| Muted shopping feed, [storyboard](examples/short-board.md) | 97 | 98 | 20, 19, 20, 19, 20 |
| Click-to-play horizontal video, [synopsis](examples/long-synopsis.md) | 98 | 99 | 20, 20, 20, 19, 20 |
| Click-to-play horizontal video, [storyboard](examples/long-board.md) | 97 | 97 | 20, 20, 20, 18, 19 |
| Lowest score | **96** | **97** | Zero critical findings in either round |

## What the readers saw

The first shopping-video synopsis scored 20, 20, 20, 20 and 16. The first board scored 20, 20, 18, 19 and 20. Both readers identified the same ambiguity. The hand wiped the cup's rim and fastened a tab between inversions. The revised demonstration wipes the outside seam once in each trial and keeps the hold and height comparable. The product tag now offers sizing to people who want a spare. In the final read, the raised tab still makes the outcome predictable and viewers have several details to register on a phone in three seconds.

The first paper-bridge synopsis scored 20, 20, 20, 19 and 19. The board scored 20, 20, 20, 18 and 19. The axle hitting the inverted fold was difficult to see. Repeating that failure, moving the wooden banks and following the empty return journey added time after their purpose was clear. The revised action shows the front wheels lifting and one spinning, marks the banks during the first fold, shows the bus reaching the landing and ends on the occupied ferry. The board shortened from 182 to 162 seconds. Both final readers could identify the simultaneous crossing that answers the title. The board reader still identified the pencil-marking beat, the lead-in to the final test and the passenger handoff as possible exits for challenge-first viewers.

The writing guidance now asks for matching handling in demonstrations, a genuinely motivated next action and a cut or new consequence once a question has been answered. These are editorial judgments about timed text plans. The four panel scores use points out of 100. They contain no measured audience retention, CTR or purchase outcomes.

## Public entry points and objective checks

The installed-style stdio bundle exposed the eight factors. A local client ran the two examples through `scenario_check`, `project_manage`, `story_sequence`, `story_scene`, `story_shot` and `storyboard_read`. It compared the stored shot text and durations with the reviewed cards and compared per-format writing guidance across stages. The demonstrations ran as text-only boards. The 20-second short has six planned cards and the 162-second horizontal video has thirteen. Together the examples select every factor. Tests also exercised all eight choices in each format at both authoring stages, saved project defaults, selected-scenario inheritance, explicit clears, concurrent-edit guards, invalid data, legacy options, blind packets and the English and Korean offline review labels.

The repository's full server build and 1,496 tests passed. Skill lint passed 17 rules across 35 skills. The existing fixed-size image framing test now sets its clock within its fixture model's availability. Its unpinned date first caused the test to fail on the model's December 1 retirement. An unrelated headless Chrome cover test also failed on one run and passed on rerun.
