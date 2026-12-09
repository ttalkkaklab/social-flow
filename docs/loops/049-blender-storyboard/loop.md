# Blender storyboard acceptance

On 2026-12-09 the user requested test-driven adversarial evaluation and improvements until the score reaches 95/100. Evaluate the mandatory storyboard animatic and its per-shot camera direction. The target requires a passing build and test suite, a score of at least 95, and zero target-blocking defects.

| Criterion | Points | Award rule |
| --- | ---: | --- |
| Workflow and rendering | 40 | Eight points per demonstrated capability below. A reproducible material failure of any capability blocks acceptance. |
| Objective checks | 25 | Award all 25 for successful server build and contract tests, skill lint and diff whitespace check. Any failure blocks acceptance. |
| Regression tests | 15 | Three points per capability exercised at the relevant boundary by a test that would catch its reported failure. |
| Evidence and repeatability | 10 | Two points each for reproducible commands, deployed MCP surface coverage in the local build, a decoded real Blender MP4, inspection of actual scene-camera or image evidence, and independent verification. |
| Scope and compatibility | 10 | Five points for changes confined to this feature and its verification. Five for preserving readable earlier boards, valid fixed/moving setups and reuse on resume. |

1. The storyboard/director handoff and the shot image request and adoption paths enforce the required preview at their respective scopes. An untouched current reel can be reused.
2. Preview validity tracks the shot order, direction and staging. Missing or stale required render evidence is refused and re-rendering restores the workflow.
3. Each shot uses its authored framing, angle and viewpoint, including distinct shots sharing a set.
4. The rendered camera follows the planned hold or movement, including its direction and relevant waypoints. Contradictory paths are detected. Judge routine authored uses and counterexamples with visibly wrong motion, including legitimate moving subjects or combined movements.
5. The assembled Blender reel plays the shots in order with the appropriate camera aspect and usable composition frames for image generation.

Score only observable behavior or cited artifacts. A speculative possibility earns no deduction without evidence. Each verifier receives the same rubric and can run independent local probes. Benchmarks, audits and renders use temporary or synthetic episodes.

## Reproducing the checks

Run the following commands at the repository root. The retained fixture uses a marked Blender set, two actors, a handover, two distinct shots and four outgoing camera guides. It requires Blender and FFmpeg.

```sh
(cd server && npm run check)
node skills/platform-guide/references/skill-lint.js
git diff --check
fixture_dir=$(mktemp -d)
SOCIAL_FLOW_LOCATION_TEST_OUTPUT="$fixture_dir" node --test --test-name-pattern='sheet rigs, a wrist handover' server/test/location.test.mjs
```

The last command prints the retained MP4 path. Its 96 frames span two shots at 24 fps. The test decodes the reel and compares the four outgoing image guides against their intended video frames.

## Result

The owner ended iteration and requested the current implementation be merged into dev. The independent scores were 56, 67, 67, 89, 89, 89, 89, 89, 84, 89, 89 and 84 out of 100. The 95-point target remained unmet. The open finding concerns the direction of travel during combined camera moves. The twelfth report records the reproduction and controls.
