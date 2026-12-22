# Independent action review

Antigravity reviewed the design and implementation separately in read-only sessions. The ratings below apply to the material submitted for each assessment. Both reviews were qualitative. A clip requires a separate playback assessment.

| Criterion | Maximum | Design round 15 | Implementation round 7 |
| --- | ---: | ---: | ---: |
| Physical direction and causality | 25 | 24 | 25 |
| Route correctness | 25 | 24 | 25 |
| Integration and continuity | 20 | 19 | 20 |
| Evidence and uncertainty | 20 | 19 | 19 |
| Tests and usability | 10 | 9 | 9 |
| Total | 100 | 95 | 98 |

## Design

The first ten reviews used fresh sessions. The final five used one independent session to retest counterexamples against successive revisions and prototype evidence. The final revision is [the reviewed design](design.md).

| Round | Score | Antigravity session | Design SHA-256 |
| --- | ---: | --- | --- |
| 1 | 67 | cbce8d62-5dc5-45e4-9288-4402e0d69bc2 | ae7dd355943b1dfde32e43327a9b1fd6776d3ebc29c649b0db1a237123e85636 |
| 2 | 81 | cea785c0-b720-464f-a21d-c8fe6d23bd32 | 36da77fa219f7ad1585e5f46c45bada6b88a76fc7e411d84853e7f81d810f6d2 |
| 3 | 82 | 89e8e015-aac0-4852-bd66-f0b4e8564b72 | 1c36358035febe8f7db48981055e9720cb13eebfc3cf008d72d681e96178ff80 |
| 4 | 80 | 33841014-c7bd-4728-b1ee-b90dd068ad74 | 1a0fa68a5d59c495d84f529c518eeb23ed102899f5d948407397c1d3328772ee |
| 5 | 80 | 2158bcfa-b788-4ab1-9b92-19ccd0db3aa4 | f9ac85477fd3368a0ab9d2df3b3856852927333febef63efed8e84adb806b881 |
| 6 | 82 | a64405ea-11fa-48f0-bf6b-6dac480a9006 | ab7ab06eb993346132b2377a783e50f210e169d7fcc79492583c42fda04a0664 |
| 7 | 80 | dd546753-1f19-4a17-a0db-6c6da588ce80 | a66f3ac8223d36163a9a1bcd75f087f4aaecd8607474c7690404e20a52ff9155 |
| 8 | 81 | 8699fa7f-7708-4283-b07f-71fde9b1c8cb | 3d6056ea5f6caba812a8544c322b824330b3aa10e31ed2706dba6e5c297cde6a |
| 9 | 85 | da039948-7311-4c3e-86c1-7f5f246cf29f | 939c503848bf4ba40c36badb65bf37c466e9697ee12fbc261376f1c6a923fbf7 |
| 10 | 79 | 21cb5b8e-4982-44d6-a8cb-9b6d0a2702db | 568ea984211b471cbdeef2f79a7bd1b5a24bc291a0c30b10408a37e820989b45 |
| 11 | 82 | e56254af-1742-4637-a25c-99245cade2a4 | 77305cd65610a3b7f0d1dd5922d5f87dc856fe68afa744f00c1a28b2df0d0a8e |
| 12 | 92 | e56254af-1742-4637-a25c-99245cade2a4 | d3fd81e746e396bfa7d37d6f644ede39ad4a481dfbd127aa0315aa1a175da727 |
| 13 | 94 | e56254af-1742-4637-a25c-99245cade2a4 | 1f013439c444b465e0f669c8ca0f2b505c8881a07fd6f1118f211ed09e66cd52 |
| 14 | 95 | e56254af-1742-4637-a25c-99245cade2a4 | dd4eb2507bdc7701d2c294627d3dec185008fa400087b12354af6960d9e7cb98 |
| 15 | 95 | e56254af-1742-4637-a25c-99245cade2a4 | 645de16cc5bff779d99041c5a57be770b8dba3cb657fc0910691a7dce02102ec |

The largest changes concerned operation discovery, timing, consent for pictures kept local, and the difference between apparent camera travel and subject travel. The prototype exercised conflicts, role changes, replay and uncertainty. The implementation rejects missing timing, keeps existing motion text verbatim and checks incidental contact against the authored kind.

## Implementation

Session 5f6fc6cc-c958-4536-b972-4d818126aef4 scored the patch 76, 86, 89, 92, 96, 96 and 98. The reviewer read source, tests, incremental excerpts and test reports. The sixth assessment checked required local poses outside exchanges, quiet first setups, resolved groups and old camera prompt locks. The seventh checked the common wording rule and a regression test for missing pixel aspect metadata. The reviewer did not run the full suite or inspect generated footage.

Two further reviews scored 97 and 98 after a playback check exposed a late spoken turn. H3 can accept a complete on-screen line immediately before its action in a single continuous shot. Round eight raised the risk of leaving another copy in the dialogue paragraph. Round nine checked the existing voice attribution guard and a new regression test that reproduces the proposed edit and confirms rejection. The tests also reject moving the line to an unrelated moment, dropping a movement or changing the delivery. The model still decides when to play the line. Review its actual timing and the speaker's mouth before accepting the take.

Rounds ten and eleven both scored 98. They covered the dialogue writer, its public schema and the check that a production copy preserves the original performance. A line can name its scenario event. A changed binding invalidates the old prompt. Changing the speaker or words drops an inherited binding. The writer warns when a scene has no matching event.

Round twelve scored 98. A production edit exposed a stereo requirement on the H3 source video route. A separate 32 kHz input keeps the original voice and the draft cache intact. Tests compare both channels and the plan hash. A second failure exposed a conflict between the continuous shot guard and the generated instruction to edit a clip. The old wording failed before a continuous plan could be saved. The revised default names the source movement and timing. A motion reference without a source video still fails before submission.

* Preserve the existing migration path for boards that opt into the action policy. Under that policy a camera anchor on a moving H3 shot consumes a verified picture slot even when the acting picture is optional. A standalone pose can remain local only with its written action and disclosure at approval.
* Compare the entire non-moment part of each saved card, including guide files, basis and checksums. Changing a guide role requires fresh inspection. Cue-only changes keep the same picture basis.
* Resolve the effective model from the request. The Flow editor exposes its current model directly. Its preview remains available for rehearsal while the guarded save requires a managed timing row.
* Enforce both trace limits. A 1,201st decoded frame is an overflow sentinel. Long clips cannot produce a partial trace presented as complete.

The wording check catches some empty descriptions. An editor must still verify that the words identify the actor, physical cause and result. After round six the wording check adopted the same travel verbs for nouns and pronouns. Reordered cards fail the guarded comparison to preserve playback order. Tests cover grouping and approval but do not simulate replacing a file between the two reads or saving an entire grouped H3 pair in the guarded editor.

All footage, prompt receipts, project paths and cast records stay outside the repository.
