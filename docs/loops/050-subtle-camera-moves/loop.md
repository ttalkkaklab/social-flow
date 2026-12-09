# Subtle camera moves and reasoned holds

On 2026-12-09 the user asked for the camera design in the EP03 analysis to be implemented and improved through test-driven adversarial evaluation until the score reaches 95/100. The target requires a passing build and test suite, a score of at least 95, and zero target-blocking defects. The loop stops after five iterations at most.

Target statement: implement section 6 of the EP03 camera analysis (four camera states, micro moves with a derived end guide, model wording, Blender staging and measurements, report-only findings, guidance) in the social-flow plugin.

Classification: feature implementation. The rubric below was confirmed by the user and is frozen for the loop.

| Criterion | Points | Award rule | Blocks acceptance |
| --- | ---: | --- | --- |
| Functional completeness | 40 | Five points per capability below that exists and is reachable through the public tools. A placeholder or an unreachable capability earns nothing. | yes |
| Objective gate | 20 | All 20 when `(cd server && npm run check)` exits 0. A lone `cover_chrome_failed` in `cover.test.mjs` is rerun once on its own. | yes |
| Tests cover the new behavior | 15 | 15 × (capabilities with a case in their module's own test file that would fail without the change ÷ 8), rounded down. Capability 8 counts when its executable part (tool descriptions or the review page data) has a case. | no |
| Compatibility | 10 | All 10 when a board at `sceneCameraVersion: 1` compiles the same prompt and keeps the same plan id before and after the change, and no board write that succeeded before is newly refused. Any counterexample earns 0. | yes |
| Conventions | 10 | 10 minus 2 per violation class: non-English repository text, a banned Korean ending in changed documents, a test file that matches no module, `server/dist` out of step with `server/src`, a skill-lint or `git diff --check` failure. | no |
| Scope | 5 | All 5 when every changed file serves this feature or its verification. | no |

## Capabilities

1. **Four camera states.** On a `sceneCameraVersion: 2` board `storyboard_scene.directionDefaults` takes `cameraMoves[].amplitude` (`full` by default, or `micro`) with a `scale` between 0.90 and 1.10 on a micro dolly, `cameraHolds` rows with a picture beat and a reason, and `cameraRest` (`locked` or `unset`) for beats that neither list names. Input the tool cannot use is refused; nothing else is.
2. **Version handling.** A new story-first board starts at version 2 with `cameraRest` reading as `locked`. A version-1 board can be raised to 2 through a public tool, and a board keeps the version it has.
3. **Prompt compilation.** Every route that composes a scene prompt writes the static sentence for a reasoned hold and for a locked rest, no camera sentence for an unset beat, the model's own wording for a micro move, and today's wording for a full move.
4. **Model wording.** A micro move reads `with small amplitude at slow speed` on MiniMax H3 and `slightly` on Seedance 2.5. LTX and Veo take no amplitude adjective and land on the end composition.
5. **Derived guide picture.** A micro dolly gets its second guide by cropping the shot's own picture by `scale` around the target, with no image generation call. A push-in starts on the picture and lands on the crop; a pull-back starts on the crop and lands on the picture. The derived picture is bound as the shot's camera anchor and reaches the video plan's required pictures.
6. **Blender staging and measurements.** The animatic moves a micro dolly by the distance its `scale` implies, eased at both ends. Every staged shot records its measured size change, travel and rotation, and the review page shows them.
7. **Report-only findings.** `camera_hold_unreasoned`, `camera_move_unset`, `camera_policy_motion_words`, `camera_route_shape`, `camera_move_repeat` and `camera_turn_held` are printed where the board is written or read. None refuses, and none sits inside the manifest an approval signs.
8. **Guidance and review.** The storyboard and camera-review skills, the directing references, the director agent and the tool descriptions describe the four states, where a micro move belongs and where a hold is right. The review page shows each shot's state.

Score only observable behavior or cited artifacts. Each verifier receives this rubric unchanged, runs its own probes on temporary copies or synthetic episodes, and reports an executed break-attempt table. No verifier edits the repository or a live episode.

## Checks

```sh
(cd server && npm run check)
node skills/platform-guide/references/skill-lint.js
git diff --check
```

## Result

Achieved at iteration 2 of 5. The agreed bar was a score of 95 or more with no blocking defect; the verifier's own PASS line starts at 90, so the bar is read from the score.

| Iter | Score | P0 | Objective gate | Verdict |
|------|-------|----|----------------|---------|
| 1 | 100 | 0 | exit 0, 1,695 pass | PASS, then reopened |
| 2 | 100 | 0 | exit 0, 1,698 pass | PASS |

Iteration 1 was reopened after its score. A probe on two routes that round had only read from source found that a micro move on the first shot of a multi-shot Seedance reference scene or Higgsfield scene was refused at planning. `iter-2-summary.md` records the cause and the fix, and the second verifier was told to look where the first had not.

Artifacts: `loop.md`, `iter-1-summary.md`, `verify-1.md`, `iter-2-summary.md`, `verify-2.md`.

Left as follow-ups from `verify-2.md`, none blocking:

1. A stale pull-back approval is refused with the speaker-conflict wording instead of the general stale message.
2. A micro dolly on a picture too small to crop is refused with advice to draw a distinct composition, which a derived crop cannot follow.
3. A Higgsfield plan carries no `promptGuidance`, so the camera advice rows appear on `storyboard_read.cameraAdvice` and not beside that plan.
4. The repeated camera sentence in an H3 shot paragraph predates this change: the committed build writes a full move's sentence in the shot header and in the shot body.

Checked after the second score, with no edit to the tree: a silent three-shot scene on the Seedance, Veo and LTX API image adapters is refused at planning with or without a micro move (`scene_inputs_unsupported`: those adapters have no input for a later shot's picture or a cut), and the committed build refuses the same locked scene. A micro move reaches those adapters on a one-shot take.

Not verified by either round:

- No take was rendered. Whether a model follows the micro wording, the cropped landing or the reference pair is not measured.
- Higgsfield approval needs a gateway quote and was not run.
- The Blender animatic was not rendered for a micro move; the staging and measurement functions were run with numbers.
