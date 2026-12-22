# Review of the OpenAI image design

[Later Antigravity review and changes](antigravity-review.md) · [Implementation](implementation.md)

**2026-12-22 · Design only · [Blueprint](blueprint.md) · [Provider evidence](api-matrix.md)**

The first independent read-only review scored 91/100. It found no P0 defects, three P1 discrepancies and two P2 recommendations. The second review checked the revised files. Its findings follow the local verification record.

## Local verification

| Check | Result | Scope |
| --- | --- | --- |
| Clean archive of `096d2456` with locked dependencies | `npm run check` passed 2,199 tests, zero skipped. The skill linter passed 19 rules across 42 skills. | Existing implementation only. The archive kept generated files away from the working tree. |
| Offline OpenAI SDK capture | JSON and multipart encodings differed as described in the [observations](api-matrix.md#observations-in-social-flow-013612). | Fake fetch, no credential or provider I/O |
| [Schema](contract.schema.json) and [fixtures](examples.json) | Ajv 8.20.0, draft 2020-12, all 51 expectations matched. Each of the eight IDs has a positive structural example. | Proposed contract. Each fixture's `value` is the instance and `valid` is its expected structural verdict. |
| Independent matrix of structural combinations | 480 matched, zero discrepancies. Eight IDs × two operations × six quality settings × five output formats. All other options fixed to a basic direct request. | Tests eligibility rules in the proposed schema. Excludes project access, GIF pixel budgets, authorization and runtime checks. |
| Diagram parsing | Mermaid 11 parsed one journey, one entity diagram and two sequence diagrams. | Syntax only |

## Independent review after revisions

### Overall score of 100/100

| Area | Score | Evidence |
| --- | ---: | --- |
| Section completeness | 40/40 | All ten numbered sections contain substantive content. Filesystem records and locks replace SQL tables. |
| Code pollution | 15/15 | Four Mermaid diagrams and one tagged pseudocode block. No implementation code found. |
| Data model and API consistency | 15/15 | The revised schema and runtime checks cover all three prior discrepancies. |
| HITL validity | 10/10 | Four trigger categories, six linked decisions, question guidance and automatic decisions. |
| Design and implementation consistency | 10/10 | Design-only allowance under the rubric. No runtime credit is implied. |
| Cross-document consistency | 10/10 | All 13 referenced test files exist. Ajv 2020 matched 19 positive and 32 negative fixtures. |

### Previous findings

| Finding | Disposition and evidence |
| --- | --- |
| Unrestricted nested public fields | Resolved. `contract.schema.json:177–225` closes metadata, usage, token detail, readiness and error records. Injected `output.base64` failed validation. |
| Contradictory completion and selection states | Resolved. `contract.schema.json:227–241` rejects null single-result aliases, errors on completion, repeated identical slots and an invalid single-result selection. `blueprint.md:255` assigns index continuity, path identity and exact selection projection to runtime checks. |
| Mandatory parent for original inputs | Resolved. `blueprint.md:92` allows an input without a previous output. |
| Retention, approval and transmitted content | Resolved. `blueprint.md:105,233–236,245` binds the authorized scope to the plan, checks it under lock and sends captured bytes. |
| Duplicate targets and unsupported multipart references | Resolved. `contract.schema.json:94–98` restricts target position and multipart locators. `examples.json:621–659` adds rejection cases. |

### Remaining issues

No P0, P1 or P2 findings. All seven independent counterexamples from the first review now fail structural validation. The score measures design completeness under the ASTRA rubric. Provider entitlements, live generation, billing and runtime enforcement remain unverified.

ASTRA_REVIEW_RESULT: score=100 verdict=PASS p0=0
