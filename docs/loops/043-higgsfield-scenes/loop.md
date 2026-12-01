# Higgsfield storyboard video

Target, December 1, 2026: Improve Social Flow so a user can choose Higgsfield for an approved storyboard scene. Preserve shot order, model-specific references and dialogue, obtain a live quote, bind approval to that exact request, and track its job and output through the required remote GenAI gateway. Continue until an independent adversarial score reaches 95/100 with zero critical defects.

| Criterion | Points | Evidence |
|---|---:|---|
| Functional completeness | 40 | Normal storyboard entry, provider-specific prompt and references, quote, approval, submission, status and attachment |
| Objective verification | 25 | Social Flow build and contract suite, skill lint, gateway tests with an isolated database |
| Regression coverage | 15 | Happy path and meaningful failure, replay, stale-plan and provider-boundary cases |
| Project conventions | 10 | Installed tool lanes, source and distribution alignment, ownership and readable code |
| Scope and safety | 10 | Explicit selection, credit and workspace isolation, no duplicate charge, no unrelated production changes |

An incomplete primary path, duplicate paid submission, unapproved generation, or failing objective gate is critical. Run the independent review after the objective gates pass. Live paid generation and production deployment are outside this evaluation.

## Result

The owner closed the review after the fifth iteration and requested a merge to `dev`. The last independent score was **94/100** against a target of 95. The reviewer found zero critical defects, two P1 issues and one P2 issue. The fixes listed in the [final report](verify-5.md) remain open at this cutoff.

| Iteration | Score | Critical defects |
|---|---:|---:|
| [1](verify-1.md) | 85 | 1 |
| [2](verify-2.md) | 81 | 3 |
| [3](verify-3.md) | 86 | 2 |
| [4](verify-4.md) | 87 | 1 |
| [5](verify-5.md) | 94 | 0 |

Social Flow `708dff01` passed all 1,510 tests, the distributable rebuild and the installed MCP catalogue check. The [GitHub Actions run](https://github.com/ttalkkaklab/social-flow/actions/runs/46588873408) passed on the same commit. Gateway `38d431f5` passed 1,586 tests against the isolated PostgreSQL instance, with 193 skipped.
