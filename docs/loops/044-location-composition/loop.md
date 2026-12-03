# Loop 044 — location composition from a 3D set

Date: 2026-12-03. Preset A (feature implementation), adjusted: one measured-effect criterion
added at the user's request. Frozen at start; not edited during the loop.

## Target (verbatim)

장소 구도 고정: 장소 3D 세트(이미지+three.js) 기반으로 샷 카메라별 구도 가이드(구도만)와 실제 장소
이미지를 함께 보내 정확한 구도·캐릭터 위치의 샷 이미지를 만들도록 social-flow 플러그인을 개선.
적대적 평가 95점 이상까지 반복.

Exit gate (user's threshold, stricter than the skill default of 90): score ≥ 95 AND p0 == 0
AND the objective gate exits 0. Max iterations: 5 (user's choice).

## Capabilities named by the target

- **C1 three.js composition guide.** A shot camera renders the location set to start/end
  composition-only PNGs without Blender, with the same camera numbers and the 36 mm horizontal
  sensor as the Blender lane; surfaces carry no look, figures carry blocking.
- **C2 image ↔ set alignment.** A `location_manage` action renders the set from each panel's
  camera (front/back), overlays the location's real panel image and reports an alignment
  score, and supplies the guide renders to paint panels from the set.
- **C3 shot_image sends guide + real place.** On a location with a set, the guide is Image 1
  and the real panel matching the camera direction rides along, kept ahead of lower-priority
  references; the prompt locks camera, layout and character positions.
- **C4 composition check after generation.** Completing a generated start image records an
  overlay and an alignment score against its guide and reports a warning below threshold;
  it never refuses.
- **C5 default flow.** A location used by two or more picture shots gets a set before shot
  images: skills, references, CLAUDE.md and tool warnings say so.

## Frozen rubric

| # | Criterion | Weight | Award rule | Evidence | P0 |
|---|-----------|--------|-----------|----------|----|
| 1 | Functional completeness — C1–C5 exist and are reachable through MCP tool actions | 35 | 7 per capability implemented end to end (a placeholder body or an unreachable path counts 0) | file:line per capability | yes (below 35) |
| 2 | Objective gate — `cd server && npm run build` and `HOME=$(mktemp -d) npm test` | 20 | all-or-nothing: both exit 0 → 20 | command + exit code | yes |
| 3 | Measured effect — a pilot of at least 3 shots in one location, in a scratch copy, generated with the Codex built-in image tool through the new path and through the old (no set) path | 20 | 20 × (pilot shots where the new path's alignment score beats the old path's AND the saved overlay shows figure positions matching the blocking) / (pilot shots), rounded down; no pilot = 0 | score table file + overlay image paths | yes (below 20) |
| 4 | Tests cover the new behaviour — at least one case per capability C1–C4 in the module's own test file (CLAUDE.md test rules) | 10 | 2.5 per covered capability, rounded down | test file:line ↔ capability | no |
| 5 | Docs and directive consistency — CLAUDE.md directive and skill/reference docs describe the new flow; no sentence left that contradicts it; D8 scan clean on changed prose; repository prose in English | 10 | 10 − 3 per contradiction or violation (floor 0) | grep + file:line | no |
| 6 | Surgical changes — changed files stay within the location / shot-image code, its runtime and build, their tests, the named docs and this loop folder | 5 | all-or-nothing | `git diff --name-only` | no |

TEST_CMD: `cd server && npm run build && HOME=$(mktemp -d) npm test`

## Amendment to criterion 3 (2026-12-03, after iteration 2, by the user's choice)

The table above is unchanged; this section replaces only how criterion 3 is measured. Question put to the user after
verify-2 (83, P0 on criterion 3), verbatim:

> 장소 구도 루프가 2회차에서 83점입니다(P0 1개). 걸린 곳은 고정 기준 3 '파일럿 실측 효과'입니다. 이 기준은 샷마다 새 경로
> 점수가 옛 경로보다 높고, 겹쳐 보기에서도 인물 위치가 맞아야 점수를 줍니다. 그런데 화면 전체 점수는 인물이 많은 장면에서 우연
> 수준이라 차이를 가려내지 못합니다. 고정된 세 샷 가운데 두 샷은 이야기 문장이 이미 인물 좌우를 정해 두 경로가 같은 그림을
> 그립니다. 그래서 지금 기준으로는 95점에 닿기 어렵습니다. 어떻게 할까요?

The user's answer: "기준 3 수정 후 계속 (Recommended)" — option text: 측정을 '새 경로 그림에서 각 인물의 머리 중심이 가이드
윤곽 안에 드는가'(인물별 판정)로 바꿉니다. 같은 세 샷을 경로마다 2장씩 다시 생성하고 남은 3회 안에서 반복합니다.

Amended measure, fixed before any measured picture of run 4:
- Shots: s0034, s0036, s0044 as before. One measured run (run 4): both arms, 2 pictures per arm per shot, generated
  once with the code at that point; no re-rolls.
- Outline: each shown person's guide head circle — the proxy head sphere (centre 0.91 × height above the floor, radius
  0.09 × height) projected through the shot's set camera. Checked to coincide with the drawn proxy heads
  (pilot heads/dev/check.jpg).
- Head centre: Apple Vision (`VNDetectHumanBodyPoseRequest`, mean of the nose, eye and ear joints above 0.1 confidence;
  a face rectangle centre where no pose head covers it). Detections are numbered and unnamed; identity (which numbered
  head is which character) is assigned by the verifier from the picture.
- Inside: the head centre lies within 1.5 × the circle radius of the circle centre. Tolerance set on the development
  pair only (s0040, s0045: the pictures with the people swapped must fail, the pictures with the people in place must
  pass) and not changed afterwards. Reason: the Vision point is the mean of face joints, which sits on the face side of
  the head, about half a proxy radius from the head centre for a person in profile or turned away. On the pair the
  in-place pictures measured 0.75–1.33 radii and the swapped ones more than 5. (The run-3 pictures had been seen and
  dry-run as a diagnostic before the tolerance was written.)
- An undetected head fails that person. A picture passes when every shown person passes; a shot counts when both of
  its new-arm pictures pass. Award 20 × counted shots ÷ 3; P0 below 20 (unchanged).
- The old arm is measured and reported beside it, not gated. The silhouette reading (head centre inside the person's
  guide mask) is reported beside it too.

## Result (2026-12-03)

Stopped after iteration 3 by the user's choice, below the exit gate. Question put to the user after verify-3: s0034
cannot pass in the remaining iterations, since its opening frame asks for a deep bow and the guide's proxy stands
upright (pilot.md, "Why s0034 cannot count"). The user's answer: "93점으로 dev 머지 (Recommended)" — record the
shortfall and the limit here, then merge to dev.

| Iter | Score | P0 | Objective gate | Verdict |
|------|-------|----|----------------|---------|
| 1 | 80 | 1 (criterion 3) | build 0, 1528/1528 | FAIL |
| 2 | 83 | 1 (criterion 3) | build 0, 1529/1529 | FAIL |
| 3 | 93 | 1 (criterion 3, amended measure) | build 0, 1530/1530 | FAIL |

Remaining P0: criterion 3 at 13 of 20 — s0034 fails both new-arm pictures (verify-3.md). Known limits carried into
the merge:
- The image model followed the words and the place picture over the grey guide; the guide's camera distance and
  foreground framing were often not kept (CLAUDE.md, location-assets.md).
- Proxies stand upright; a shot whose opening action changes the body (a bow) cannot be matched head for head.
- When a shown person stands between the lens and the view subject, the guide holds both and draws the subject
  smaller than its crop asks (s0034: a third of a waist-up crop); nothing reports it yet.

Artifacts: loop.md, baseline.md, validity.md, pilot.md, verify-1..3.md, iter-1..3-summary.md; pilot pictures and
scripts under ~/Documents/social-flow-pilots/044-location-composition/ (local, not committed).
