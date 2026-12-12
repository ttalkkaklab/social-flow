# Shot video: one shot, one camera, one call

Date: 2026-12-11. Classification: feature implementation with a consistency audit (preset A, adjusted).

## Target

Verbatim, from the user:

> 스토리보드 템플릿에서 지금 프롬프트는 씬별로 만들어지는데 씬은 실제 현장에서의 개념과 동일하게 적용하고 샷별로 프롬프트를 만들도록 수정하고 싶어. 한 샷도 현장에서 처럼 하나의 카메라로 이어지는 개념을 그대로 적용하고 싶어.
>
> 호출도 샷마다야.
>
> 카메라 워킹은 샷에 무조건 설정해야 하게 해줘.
>
> 샷에 시작이미지(필수) + 참조이미지(모델별 가능 개수) 로 설정할 수 있게 하는 방향으로 설계 해봐줘.
>
> 프롬프트가 샷단위로 되는거면 등장인물도 샷단위로 설정해야 영상모델 호출할때 해당 캐릭터들만 파라미터로 주는거 아니야?
>
> 코드구조나 모듈구조도 신경써서 클린하고 좋은 네이밍 규칙으로 해줘
>
> 구현완료되면 적대적으로 상호 모순되는 부분들이 없는지 분석하고 평가해서 평가점수 95점 이상이 될때까지 개선해줘.

A board that carries `STORY.shotVideoVersion: 1` treats a scene as a set does (one place, one stretch
of time, one event) and a shot as one uninterrupted camera run with its own camera work, pictures,
prompt and model call. Boards without the marker keep the scene contract.

## Exit gate

Score of 95 or more, no P0 defect, and the objective gate exits 0. The verifier's tail line says
`verdict=PASS` at 90; this loop branches on `score >= 95 && p0 == 0`. Five iterations at most.

## Frozen rubric

A contradiction is two code paths, or a code path and a document in the declared scope, that disagree
about who owns an attribute, whether a write or a call is allowed, or what a number means.

| # | Criterion | Weight | Award rule | Evidence | P0 |
| --- | --- | ---: | --- | --- | --- |
| 1 | No contradiction inside the contract: the eight capabilities below | 35 | 35 × (proven capabilities / 8), rounded down. A capability is proven only when the verifier reproduces it through the built `server/dist` handlers and a bypass attempt of its own fails. One reproduced contradiction inside a capability counts it 0. | file:line and the probe command with its output | yes, where a paid call could be submitted for the wrong unit |
| 2 | Documents say what the code does | 15 | 15 minus 3 for each statement in `CLAUDE.md`, `README.md`, `skills/**/*.md` or this directory that names a code, field, tool argument or number the build does not produce on a shot-video board, and for each shot-video rule the build enforces that a document in scope contradicts. Floor 0. | document line and the probe that contradicts it | no |
| 3 | Objective gate | 15 | All or nothing: `cd server && HOME=$(mktemp -d) npm test --silent` exits 0. | command and exit code | yes |
| 4 | Tests cover the new behaviour | 10 | 10 × (capabilities with at least one test on the new code path / 8), rounded down. | test file:line per capability | no |
| 5 | Boards without the marker behave as before | 15 | All or nothing: against the base build (`8a191247`), a board without the marker gets the same write findings, the same signed direction and review revisions and the same plan ids, on the fixtures the verifier builds and on the replay evidence it re-runs or samples. | replay command and counts | yes |
| 6 | Module structure and naming | 5 | 5 minus 1 for each rule of the shot-video contract stated in two places that can drift apart, and for each new exported name that says something other than what it does. Floor 0. | file:line pairs | no |
| 7 | No unrelated edits | 5 | All or nothing: every changed file is inside the declared scope. | `git status --short` against `8a191247` | no |

### Capabilities

1. **Ownership.** On a marked board every attribute has one owner. A write that puts a call's
   attribute on the scene (parts, an opening or ending picture, a prompt, pacing, camera rows) is
   refused. Camera work on a shot of an unmarked board is refused. The marker cannot be dropped and
   `sceneCameraVersion` cannot sit beside it.
2. **Camera work is required.** Every path that draws or renders a generated shot refuses one
   without camera work: `shot_icons` on the shots it touches, `shot_image`, `video_plan`, the
   completion of the storyboard stage and a `ready` camera review. No input leaves the camera to the
   model.
3. **One shot, one call.** `video_plan` needs a shot id. The request carries that one shot, the
   voice of the one person who speaks in it and pictures of the people it shows. Attempts, approval
   and the selected take are keyed per shot.
4. **Readiness.** A shot without a length or its three states is refused at planning with the code
   that names the missing statement, and the camera review gate does not mask it.
5. **Length.** The take's length follows the model's clip grid and reads the same in the plan
   (`sceneDurationSeconds`, `shot_take_handle`), on the review page and in the registry
   (`clipFrames`). Nothing trims a take.
6. **Pictures.** A generated shot needs its start image before video. The review page and
   `video_catalog` read picture slots from one registry table.
7. **Raise.** Raising a scene-contract board moves each value a call stated to exactly one shot or
   refuses, and the raised board reads back and takes further writes with no finding the raise
   itself introduced, apart from the report of shots still without camera work.
8. **Prompt.** A video prompt is read and written per shot, the scene has none, and saving a
   shot's prompt does not make its own camera review stale.

### Declared scope

`server/src/`, `server/dist/` (committed build output), `server/test/`, `skills/`, `CLAUDE.md`,
`README.md` and this directory.

### Not scored

Whether a video model follows a shot's camera work or pictures. No take is rendered in this loop;
the rendered run on `ep03-sixth-red-dot` is recorded separately once it exists.

## Evidence gathered before round 1

Base build: `git archive 8a191247` (`skills/` and `server/dist/`).

| Check | Scope | Result |
| --- | --- | --- |
| Signed direction and authoring revisions | 85 live boards, read in place | 0 differences |
| Camera review packets (status, revision, direction revision, coverage, shots) | 6 live episodes | 0 differences |
| Dry `storyboard_apply` findings | 85 live boards (a dry run writes no file) | 0 differences; 6 boards throw the same error in both builds |
| Saved H3 scene plans replayed on private copies | 7 plans, 5 episodes | identical plan ids and advice; 1 refused alike in both builds |
| Plan attempts on a second workspace | 12, one episode | identical refusals in both builds |
| Review page export of an unmarked board | 1 episode | 0 different lines, same `video-production-data.js` |
| Base build on a raised board | `storyboard_read`, dry and real `storyboard_apply`, `shot_icons` | reads it; every write is refused (`scene_camera_owner`, `scene_reference_continuity`), marker and camera work untouched |
| Production gateway `POST /v1/generations/validate` | 2 one-shot H3 requests from a raised private copy | accepted, 124 frames each; no job submitted |
| `npm test` | whole suite | 1717 pass, 0 fail |

## Evidence after iteration 2

Run after the last edit of iteration 2 (tree `471bda0b80704ea6` over `server/`, `skills/`, `CLAUDE.md` and
`README.md`). The previous build is the same `git archive 8a191247`.

| Check | Scope | Result |
| --- | --- | --- |
| `replay.mjs direction` | 85 live boards, read in place | 0 different lines |
| `replay.mjs reviews` | 6 live episodes with camera reviews | 0 different lines |
| `replay.mjs dry` | 85 live boards | 0 different lines; the same 6 boards throw the same error in both builds |
| `replay.mjs plans` | 7 saved H3 plans on private copies of 5 episodes | identical plan ids and advice; 1 refused alike |
| `replay.mjs plans` | 12 plan attempts in a second workspace | identical refusals |
| Malformed camera work written by hand | 8 shapes on a private raised copy, read by `storyboard_apply`, `storyboard_read`, the review packet, a `ready` review and `unstatedCall` | a schema finding or a named refusal each time; no `TypeError` |
| Handlers through the built MCP server | private raised copy | `shot_icons` without `move` and with `move: null`: `shot_camera_required`. A hold with no reason: `shot_camera_work`. `video_plan` without a shot id: `scene_shot_required`. `video_plan` for a shot with no camera work: `shot_camera_required`. `shot_image` in a scene with no staging sheet: `blender_previz_required` |
| One-shot plan of a staged scene | private raised copy, scene 2 | planned; the prompt opens on the camera sentence and states the opening once |
| `npm test` | whole suite | 1719 pass, 0 fail |

## Evidence after iteration 3

Run after the last code edit of iteration 3. The tree is `7bcb111fb9f750f5` over `server/`, `skills/`, `CLAUDE.md`
and `README.md`, computed as `git add -A` of those paths into a copy of the index and `git write-tree`. The replay
and the handler probes ran at tree `4bbe94f6009b4089`; after them one planner test case and one sentence of
`scenes-schema.md` changed, and the whole suite ran again. The previous build is the same `git archive 8a191247`.

| Check | Scope | Result |
| --- | --- | --- |
| `replay.mjs direction`, `reviews`, `dry` | 85 live boards, 6 live episodes with camera reviews | 0 different lines in each; the same 6 boards throw the same error in both builds |
| `replay.mjs plans` | 7 saved H3 plans on private copies of 5 episodes, and 12 plan attempts in a second workspace | identical plan ids, advice and refusals |
| `story_scene` raise through the built MCP server | a fresh private copy of the unmarked episode | written; the text result prints "104 shots from 37 calls, 428.5 s before and 433.75 s after", 26 sentences not carried, 90 shots with no camera work; a second raise is refused (`shot_video_version`) |
| Dry `storyboard_apply` of one call key or camera row on a scene | scene 1 of that raised copy | `durationSeconds`, `referenceContinuity`, `oneTake`, `sourceVideoPath`, `motionReferencePaths`, `camera`, `cameraMoves`, `cameraHolds`, `cameraRest` and `frames.end` each refused (`shot_video_owner`). A scene `prompt` is refused earlier there by the stage order (`authoring_out_of_order`); the test fixture, which has no tracked stage, shows `shot_video_owner` for `prompt`, `h3Pacing`, filled `openingPositions` and `frames.start` |
| `shot_image` through the built MCP server | a private raised copy | a scene with a shot that states no camera work: `shot_camera_required` for a start and for an end frame. A directed scene: `frame:"end"` and `role:"scene_start"` refused (`shot_video_owner`) |
| `video_plan` through the built MCP server | the same copy | no `part` and a part letter: `scene_shot_required`. A shot with no camera work: `shot_camera_required` |
| `shot_icons` through the built MCP server | the same copy | no `move`: `shot_camera_required`. A hold with no reason and an unlisted technique: `shot_camera_work` |
| `prompt_write` through the built MCP server | three shots of a directed scene of that copy, with the `sha256` and `boardRevision` of `prompt_read` | no `part` and a part letter: `scene_shot_required`. With the shot id the plan's own prompt is written for a held shot and for a moving one; the scene's camera review stays `ready`, the scene has no prompt, and the next plan sends the stored prompt with its camera sentence once |
| `shot_prompt` with opening positions | one shot of that copy | written; the card and the shot's call read the same positions, the scene's list stays empty and the H3 plan prints none. `video-routing.test.mjs` plans the same raised fixture on both models: LTX prints the positions and refuses a shown person without one, H3 prints none |
| Review page of the raised copy in headless Chrome | 1 page | no script error; 105 cards (104 shots and the outro), 90 "camera work not set" chips, 104 length chips of which 83 show a longer take, the first shot's opening positions |
| `npm test` | whole suite | 1719 pass, 0 fail |

## Evidence after iteration 4

Run after the last code edit of iteration 4. The tree is `42e77b1279021009` over `server/`, `skills/`, `CLAUDE.md`
and `README.md`, computed the same way, and `git status --short` lists 76 paths. The previous build is the same
`git archive 8a191247`.

| Check | Scope | Result |
| --- | --- | --- |
| `npm test` | whole suite | 1720 pass, 0 fail |
| `replay.mjs direction`, `reviews`, `dry` | 85 live boards, 6 live episodes with camera reviews | 342, 45 and 894 lines; 0 different lines in each |
| `replay.mjs plans` | the two lists of saved plans | 20 and 16 lines; 0 different lines |
| Rendered findings of a dry `storyboard_apply` | the unmarked bench episode on both builds, and a raised copy on this build | the unmarked text is identical and still ends "Shared model ceiling: 14.375s."; the raised copy reads "merge the scenes; each shot stays its own call." |
| A `shotUnit` typed into an unmarked board | a private copy of an episode with a saved H3 plan | the replayed plan keeps its id with the flag typed in. With the guard in `partView` switched off for one run the same replay refused with `shot_camera_required`, so the guard is what keeps the flag unread |
| `video_plan` of a speaking shot | three shots of scene 1 of a private raised copy filled with placeholder holds, pictures and a placeholder review | each plans as one call. The king's shot sends his face with his voice and the face of the listener it shows; the princess, a bystander there, is not referenced. The princess's shot sends her face with her voice. Each prompt carries that shot's line alone, and a held shot's prompt words the hold once |
| `scene_camera_review` through the built MCP server | scene 7 of a private raised copy, 14 shots with no camera work | `prepare` returns the packet with the 14 shots unresolved; `record` with `ready` is refused (`camera_review_direction_missing`) |
| `production_workflow` through the built MCP server | the same copy | `complete` of the storyboard stage is refused (`shot_camera_required`, 90 shots named) |
| The raise in memory, nothing written | 85 live boards | 68 refuse and 17 raise, as before the two raise changes. 128 shots on 12 boards get a start image the raise wrote: each is the shot's stored start frame (`visual.frames.start`) and equals what `shotImage` read for that shot before the raise; none comes from a timed pin, a call opening or a guide frame on these boards. No raised board reads an image gap it did not have. 9 of the refusals also name a timeline |
| A shot timeline on a marked board | scene 1 of a private raised copy | a timeline counted from another shot's first frame: the plan is refused (`scene_video_timing`). The same shot with a timed start pin and no start image: `shot_image_required`. A timeline counted from the shot's own first frame plans as one call of 124 frames, with or without a start pin of the picture its start image names |
| Review page of a raised copy in headless Chrome | 1 page, one shot's start image moved to `visual.frames.start` | no script error; that shot reads "start image missing, needed before the video plan" in the page's language and its first slot is empty, and its neighbour shows its start image |

## Result

| Iter | Score | P0 | Objective gate | Verdict |
| ---: | ---: | ---: | --- | --- |
| 1 | 62 | 0 | exit 0, 1717 of 1717 | FAIL |
| 2 | 88 | 0 | exit 0, 1719 of 1719 | FAIL |
| 3 | 94 | 0 | exit 0, 1719 of 1719 | FAIL |
| 4 | 99 | 0 | exit 0, 1720 of 1720 | PASS |

Iteration 1 lost capabilities 2, 5 and 7, the unmarked-board criterion (not established by the
verifier) and three points of structure. [iter-1-summary.md](iter-1-summary.md) lists each finding
with its change. Iteration 2 lost capability 7 (the raise dropped values of a later part without a
word), six points for two document statements and one point of structure;
[iter-2-summary.md](iter-2-summary.md) lists each finding with its change. Iteration 3 lost
capability 6 (a guide frame or a stored frame stood in for a missing start image in the board's
readers) and one point of structure; [iter-3-summary.md](iter-3-summary.md) lists each finding with
its change. Iteration 4 proved all eight capabilities and lost one point of structure: the rule that
nothing stands in for a start image is keyed on the board's marker in `structure-contract.js` and on the
shot unit's flag in `video-selection.js`. The loop exits at 99 with no P0. [verify-4.md](verify-4.md) is
the verifier's report, transcribed from the message it returned.

## After the exit

The round-4 score describes tree `42e77b1279021009`. These edits followed it; no verifier has read them. The
tree is now `8d0d7b2e51dd2403`, computed the same way.

| Verifier's point | What was done |
| --- | --- |
| Criterion 6: the start-image rule is keyed twice | `shot-video.js` `startImage(card)` is its one reader. `shotCallView` builds the call's opening from it, `structure-contract.js` `shotImage` returns it on a marked board and the staged-action branch of `video-selection.js` calls it. The other branch there reads the unit's `frames.start`, which `shotCallView` built. The board's readers still ask the board's marker and the planner the unit's flag, which `partView` sets from that marker and nowhere else. |
| Finding 1: a bare `{no, summary}` in `storyboard_apply` `scenes` reports 21 `scene_location_conflict` on a raised copy | Not from the raise. `storyboard_apply` `scenes` replaces the row it names on both builds: the bare patch on the unmarked copy is refused on both (`scene_reference_continuity`), the whole unchanged row reports no violation on both, and on the raised copy the whole unchanged row reports none either. `storyboard_scene` is the writer for a scene row: it keeps a top-level key the request leaves out, merges `directionDefaults` by key and replaces `videoDirection` whole. |
| Finding 2: "which describe" after one key | The `shot_video_owner` refusal reads "carries … for one whole-scene call". |
| Finding 3: a one-shot H3 prompt says "Shot 1 appearance" and "Shot 1 follows these visual states" | Open. The same prompt repeats its opening sentence as "Opening attention" and ends two sentences on two full stops. It is left until takes of a shot-video board exist to compare wordings against. |

| Check rerun at `8d0d7b2e51dd2403` | Result |
| --- | --- |
| `npm test`, whole suite | 1720 pass, 0 fail |
| `replay.mjs` `direction`, `reviews`, `dry` and both `plans` lists against the base build | 342, 45, 894, 20 and 16 lines; 0 different lines in each |
| A shot timeline on a marked board, six variants | the same six answers as in the table above |
| A start image moved to `visual.frames.start`, a guide frame or a timed pin | the board lists the shot as having no shot image in all three; the plan is refused (`shot_image_required`) for the stored frame and the pin, and the guide-frame variant stops earlier at the camera review, which refuses an anchor on a held shot |
| The raise in memory over the 85 live boards | 68 refuse, 17 raise, 128 start images on 12 boards, 0 new image gaps, as before |
| Review page of the raised copy in headless Chrome | no script error; the rendered body is the same, line for line, as before the edits |
| `video_plan` through the built MCP server, with the gateway's validation | a silent insert and a speaking shot of the private raised copy each plan as one 124-frame call and the gateway numbers their references (`sceneValidation`); the quote is 0 USD on the caller's reservation. No take was rendered. |
