# Per-character reference sheets for shot generation

2026-12-12 · Feature implementation (A)

> 일단 모든 모델에서 합본을 사용하는 구조로 플러그인 개선해줘. 개선 후 테스트를 통해 적대 평가 95점 이상될때까지 개선해줘.
> 너가 권장하는 샷 유형에 대한 부분도 반영해줘.

> 스토리보드의 샷에서는 지금처럼 얼굴만 보여줘도되. 영상 모델 호출할때만 상황에 맞게 캐릭터 시트 합본이나 단독이미지 전달하도록 해줘.
> 어떤 케이스에서도 얼굴샷은 보내도록 해줘. 그래야 영상모델은 더 정확한거 같아.

The user narrowed the scope to video and required a separate face during the second gate. The updated capabilities below reflect those instructions. The weights, threshold and gate remain unchanged.

The user chose five rounds per checkpoint, continuing to at least 95/100 with no P0. Each round must pass `(cd server && npm run check) && node skills/platform-guide/references/skill-lint.js` before independent review. Review the plugin's shot inputs and serialized requests offline. The score does not measure likeness in generated footage.

## Frozen rubric

| Criterion | Points | Calculation and evidence | P0 |
| --- | ---: | --- | --- |
| Functional completeness | 40 | 5 per capability below with file and line evidence | Any missing capability |
| Objective gate | 25 | 25 for both commands exiting 0, otherwise 0 | Nonzero |
| Regression tests | 15 | Floor of 15 times covered capabilities divided by 8, cite tests | No |
| Conventions | 10 | Subtract 2 per class of violation of project language, test layout, documentation, generated distribution or routing rules | No |
| Scope and regressions | 10 | 10 if changed files fit this target and preserve unrelated behavior, otherwise 0. Check diff and targeted counterexamples. | No |

1. Derive one consistent face, front and back image per character from the current registered files. Detect stale sources and avoid cross-person reuse.
2. Storyboard cards keep their face thumbnails and still-image generation stays unchanged. Only video planning builds sheets.
3. Gateway H3 and LTX send faces first and use spare slots for the appropriate additional view. Check owner, prompt and voice association.
4. Other reference-capable video routes use the same policy within provider constraints. Preserve portrait permissions, explicit overrides, legacy inputs without full panels and first-frame-only contracts. Disclose constraints.
5. Always send the original face for a selected character. For a lone lead add a sheet for ordinary shots or turns, a back for a fixed rear, and no extra for a close-up.
6. Two leads each get their own face first. For more, prefer speakers and key leads within the budget. Preserve the start picture and report omissions.
7. A named hand or detail insert sends its owner’s face for identity while keeping faces outside the frame. A pure object gets no invented person. Preserve required speech.
8. Review data, reproducible input hashes, cache invalidation and the shipped plugin reflect the selected references.

Do not award credit for placeholders. A wrong owner's picture or voice, leakage of provider credentials or an unauthorized live submission is a P0.

## Result

The face-first video policy met the target in round 28. The review covered request serialization, provider constraints and offline fixtures. No live video or perceptual similarity score was used.

| Round | Score | P0 | Objective gate | Verdict |
| ---: | ---: | ---: | --- | --- |
| 1 | 0 | 1 | Fail | FAIL |
| 2 | — | — | Pass | Revised target |
| 3 | 75 | 3 | Pass | FAIL |
| 4 | 73 | 3 | Pass | FAIL |
| 5 | 0 | 1 | Fail | FAIL |
| 6 | 90 | 2 | Pass | FAIL |
| 7 | 90 | 1 | Pass | FAIL |
| 8 | 0 | 1 | Fail | FAIL |
| 9 | 90 | 1 | Pass | FAIL |
| 10 | 95 | 1 | Pass | FAIL |
| 11 | 90 | 2 | Pass | FAIL |
| 12 | 95 | 1 | Pass | FAIL |
| 13 | 95 | 1 | Pass | FAIL |
| 14 | 95 | 1 | Pass | FAIL |
| 15 | 95 | 1 | Pass | FAIL |
| 16 | 0 | 1 | Fail | FAIL |
| 17 | 95 | 1 | Pass | FAIL |
| 18 | 95 | 1 | Pass | FAIL |
| 19 | 93 | 1 | Pass | FAIL |
| 20 | 95 | 1 | Pass | FAIL |
| 21 | 95 | 1 | Pass | FAIL |
| 22 | 90 | 2 | Pass | FAIL |
| 23 | 0 | 1 | Fail | FAIL |
| 24 | 95 | 1 | Pass | FAIL |
| 25 | 95 | 1 | Pass | FAIL |
| 26 | 95 | 1 | Pass | FAIL |
| 27 | 95 | 1 | Pass | FAIL |
| 28 | 98 | 0 | Pass | PASS |

See the independent reports in verify-*.md and the corrections carried forward in iter-*-summary.md. A failed gate scores zero without independent review. Round 2 was superseded when the user limited selection to video and required a standalone face.
