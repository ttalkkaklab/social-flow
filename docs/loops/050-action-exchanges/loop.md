# Action exchanges

Date: 2026-12-10. Classification: feature implementation (preset A, adjusted).

## Target

Verbatim, from the user:

> 해당 씬에 액션이 포함되는 경우 액션에 대한 위 조건별 샷이 반드시 추가되고 이미지도 정확하게 설정되도록 개선해줘.
>
> 개선 후, 테스트를 통해 적대평가하고 평가 점수 95점 이상 될때까지 개선해줘.

"위 조건" names the three shots of an action in the user's preceding request: the shot where the
move starts, the shot where the change happens (for example the moment of impact) and the shot
that carries the reaction (the face twisting, the body landing on a table). Each must reach the
video model as a reference image inside the one scene.

## Exit gate

Score of 95 or more, no P0 defect, and the objective gate exits 0. The verifier's tail line says
`verdict=PASS` at 90; this loop branches on `score >= 95 && p0 == 0`. Five iterations at most.

## Frozen rubric

| # | Criterion | Weight | Award rule | Evidence | P0 |
| --- | --- | ---: | --- | --- | --- |
| 1 | Functional completeness: the six capabilities below | 40 | 40 × (proven capabilities / 6), rounded down. A capability is proven only when the verifier reproduces it through the built `server/dist` handlers and at least one bypass attempt of its own fails. A placeholder counts 0. | file:line and the probe command with its output | yes |
| 2 | Objective gate | 25 | All or nothing: `cd server && HOME=$(mktemp -d) npm test --silent` exits 0. | command and exit code | yes |
| 3 | Tests cover the new behaviour | 15 | 15 × (capabilities with at least one test on the new code path / 6), rounded down. | test file:line per capability | no |
| 4 | Existing boards keep writing | 10 | All or nothing: a replay of the base build (`f1e38cba`) against this build over the live `scenes.js` files finds no write the base accepts and this build refuses, and no changed start-image basis hash. | replay command and counts | no |
| 5 | No unrelated edits | 10 | All or nothing: every changed file is inside the declared scope. | `git diff --name-only f1e38cba` | no |

### Capabilities

1. **Declaration.** A write that introduces a staged action scene without a complete exchange in
   order (start, change, reaction) is refused, through `story_scene`, `storyboard_apply` and a
   scene split alike.
2. **Detection.** A write that introduces action words on a scene with no `stagedAction` decision
   is refused until the scene declares it true or false.
3. **Shots.** `story_shot` `completeScene` adds one card per phase, and `shot_image` and
   `video_plan` refuse while a phase has no card.
4. **Pictures.** Each phase's image prompt states its moment. A picture older than its phase, a
   picture with no record of the phase it was made for, and two phases of an exchange sharing
   one picture are each refused at `video_plan`.
5. **Request.** Every phase picture is in the video request with its phase sentence, in the
   planner's prompt and in a stored prompt, or the plan is refused.
6. **Whole exchanges.** Parts and the split hints the tools print never put a seam inside an
   exchange.

### Declared scope

`server/src/`, `server/dist/` (committed build output), `server/test/`, `skills/`, `agents/`,
`CLAUDE.md`, `README.md` and this directory.

### Not scored

Whether a video model follows the pictures it is sent. No take is rendered in this loop, so the
rubric reads the inputs the tools enforce and nothing about adherence.

## Result

Achieved at iteration 2 of 5 and confirmed at iteration 3 after one more fix.

| Iter | Score | P0 | Objective gate | Verdict |
| ---: | ---: | ---: | --- | --- |
| 1 | 93 | 1 | exit 0, 1687 of 1687 | FAIL |
| 2 | 100 | 0 | exit 0, 1687 of 1687 (tree `01c822b1d046812a`) | PASS |
| 3 | 100 | 0 | exit 0, 1687 of 1687 (tree `a7500b414b84481b`) | PASS |

- Iteration 1 lost capability 2: the English word list missed twelve plain sentences the verifier
  wrote. Iteration 2 rebuilt the list by structure and added `STORY.actionDecisionVersion`, so a new
  board asks every scene direction for the decision whatever its words.
- Iteration 2 passed with one P1: phase cards could be reordered by hand. Iteration 3 refuses that
  at the write and at the plan (`action_order`) and was verified again on the final tree.
- The gate was unreliable on the author's machine for two reasons unrelated to the change. Headless
  Chrome's teardown watchdog exited 2 after a complete `--dump-dom` (also on the base commit), fixed
  in `server/src/cover.ts`. Two runs on the iteration 3 tree failed while the laptop slept; they are
  not counted.

What the loop leaves open:

1. A board made before this build has no marker. Its scenes are read by the English word list, which
   misses wording such as "sends the guard sprawling", and a state such a board already held is
   reported, not refused.
2. On a marked board a scene with no `videoDirection` writes without a decision and is refused at
   `video_plan`.
3. Nothing here measures whether a video model follows the phase pictures. No take was rendered.

Artifacts: `loop.md`, `verify-1.md` to `verify-3.md`, `iter-1-summary.md`, `iter-2-summary.md`,
`replay.mjs`.
