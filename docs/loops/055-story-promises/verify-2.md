# Independent verification 2

Reviewed the working tree on 2026-12-13 against the frozen rubric. **90/100, two P0 findings.** Both gave verified credit without eligible evidence in the required order.

| Category | Score | Observations |
|---|---:|---|
| Writing and evidence | 29/35 | The writer, director and unattended instructions share the handoff. Missing, ambiguous and reversed action passages produced findings. CTA shots and mixed speech/action order escaped the checks below. |
| Episode continuity | 20/20 | A draft source was uncertain. Completing it linked the immediate answer and the continuing arc without conferring reader support. Dropping the immediate answer flagged only that question. Duplicate references and a changed source triggered findings. A standalone result with no separate response passed. |
| Independent interpretation | 16/20 | The opening prefix contained only audience text. Disputes, stale revisions and missing comparisons stayed distinct from media inspection. The board blind export exposed superseded text in two render modes. |
| Tools and review experience | 15/15 | The focused tests exercised schema exposure, Korean presentation, dry runs, stored reads, the glossary and offline data parity. I checked the bundle for coverage code and inspected the shot links in source. I did not drive a browser. |
| Regressions and scope | 10/10 | All nine focused tests passed. No production data, external calls, paid media, builds or full-suite runs were part of this review. |

## Reproductions

Run the focused file with `cd server && node --import ./test/isolate.mjs --test test/story-promises.test.mjs`. For the additional probes I used the helpers above its first test from `server/test` with `node --input-type=module --import ./isolate.mjs -`. Each probe used a temporary project. For workflow completions I mocked only `requireStoryboardPreviz` in the test process, as in `production-workflow.test.mjs`. The reader accounts were synthetic.

Start with `save(dir)` and `board(story.option.text)`. Set `STORY.hookContractVersion` to 1, copy the selected hook, supply scene and shot summaries and use an end transition. Complete story and storyboard through `production_workflow` with the current revisions, `readFixture(revision)` and `promiseRead` from `read(['fare','gift'])` or `read(['s0001','s0001'])` respectively.

1. **P0. CTA-only evidence.** Set the only shot to `type:'points', beat:'cta'` and use `visual:{characters:[],picture:'recording',source:'recording',clip:'demo.mp4',shot:'A coin',action:story.option.text}`. Board completion returned `linked`, `supported` and no findings. Section 6 excludes CTA material. Filter every contributing shot in `promiseShots`, including speech continuations. Keep the mandatory handoff checks unchanged.
2. **P0. The spoken plant follows its payment.** In scenario beat 1 append a courier dialogue event keyed `voice` with on-screen text “I have one coin.” Bind a local plant from `voice` to `gift`. Put `['fare','voice','gift']` on one picture in a generated scene. Keep the full fare text in the shot action and the coin line in narration. Add a fourth setup observation for the line and support `plant:1` with indices 4 and 2. The blind export showed payment and the walk in event 1, then the coin line in event 2. Board completion still returned `linked`, `supported` and no findings. Compare speech and action positions in one performance order. Preserve same-shot evidence when that order is demonstrable.
3. **Blind export.** Give a motion graphic only the first fare action in `shot.motionGraphic.beats` and leave both actions in `timeline.action`. With `shot.render.mode` set to `motion_html`, coverage flagged the missing payment while `check-story.js --text` disclosed it. A recording likewise exposed a draft marker in the timeline instead of its recorded `visual.action`. Use the same medium-specific action selection for blind text and evidence. Test both cases and the two credit failures before rescoring.
