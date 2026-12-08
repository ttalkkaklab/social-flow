# Fifth independent director review

The installed workflow scored 98/100 with no blocking defects. The reviewer ran the public MCP probe against bundle `7361d9bad446` and four focused regression tests. The installed director and production guidance matched the checkout.

| Criterion | Award | Observed behavior |
| --- | ---: | --- |
| Instructions and discovery | 19/20 | The tool exposes the scene medium and per-shot graphic design. The director guide explains the choice with a performance and a diagram, then identifies the readback. |
| Ownership and edits | 20/20 | Shots and parts inherit the decision. An unrelated scene revision preserved it. A conflicting shot edit left the board hash intact. |
| Production handoff | 24/25 | Handoff caught missing graphic direction, incompatible purposes, new speech on a silent graphic or supplied recording, and original footage mixed into a generated take. After replacing the graphic with a recording, production selection passed and only the generated scene remained a video prompt target. |
| Model and existing boards | 15/15 | H3 required reference continuity for generated footage and accepted a graphic before artwork. An older scene with mixed shot routes retained both in its heading. |
| Installed workflow | 20/20 | A fresh MCP client authored and read back both treatments, checked the running module digest and reached the implementer handoff. |

The scene schema accepts a medium without the recommended viewer purpose or reason. Replacing a graphic with a supplied recording can leave the former graphic plan visible on the shot card. The recording plays through the supplied-footage route and stays out of video generation.

The five reviews scored 89, 91, 93, 92 and 98. The final integrated branch passed all 1,658 server tests and the 17 skill checks across 39 skills. No episode media was generated. To exercise the temporary board and production selection, run `node --import ./server/test/isolate.mjs docs/loops/047-scene-render/probe.mjs [plugin-root]`.

ASTRA_LOOP_RESULT: score=98 verdict=PASS p0=0 iter=5
