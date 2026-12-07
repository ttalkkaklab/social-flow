# Episode authoring acceptance rubric

The target is 95 out of 100 with zero critical defects. A fresh reviewer checks the local plugin and the EP02 review page. Each listed check earns five points on executable or directly inspectable evidence. Missing evidence earns zero. The same rubric applies to each round.

| Area | Points | Five-point checks |
| --- | ---: | --- |
| Separate role contexts | 30 | (1) A writer creates a synopsis then detailed story in a fresh worker. (2) A different worker directs the handed-off story. (3) A third worker writes prompts from the directed board. (4) Handoffs name the episode, bounded scope, inputs and their revisions. (5) Partial requests and resumed work dispatch only the needed role and respect the requested stopping point. (6) Supported hosts have an explicit fresh-context dispatch route and report missing delegation capability. |
| Stage order and changes | 30 | (1) Empty drafts or a missing synopsis cannot complete the story. (2) An unfinished story cannot advance the board in an ordered episode. (3) An unfinished board cannot receive new prompts through the normal writers. (4) Changing prose reopens the story and invalidates its dependent handoff. (5) Changing direction reopens the board while prompt-only edits preserve its revision. (6) Stale workers cannot complete a newer revision in place of the reviewed one. |
| Review page | 20 | (1) The story tab shows synopsis before detail. (2) Stage navigation and floating review controls work without granting production approval. (3) Prompt cards are expanded and navigable by scene on desktop and narrow screens. (4) The glossary is always reachable and lists the supported styles. |
| Regression checks | 20 | (1) The server builds and its full contract suite passes. (2) The skill linter passes. (3) The requested EP02 export matches the generator and keeps its source story/board. (4) Targeted regressions reproduce and protect repaired cases. |

A normal ordered path accepting an upstream skip or an approval for a different revision, a worker substituting for a missing role, damage to the real episode's sources, or a failing full regression suite blocks acceptance regardless of points. The score measures these checks. It does not estimate the chances of a future host or model following instructions.
