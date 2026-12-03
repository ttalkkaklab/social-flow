# Baseline before the loop

On `c6e67e2b` (the loop's base), `HOME=$(mktemp -d) npm test` ran 1,523 tests with one failure:
`cover.test.mjs` "a wide group shot keeps both edges in a portrait cover and compares copy at grid size",
`cover_chrome_failed: Chrome exited 2`, while other suites were loading the machine. The same file run alone passes
all 16 cases. The loop's changes do not touch the cover module; a gate run that hits this failure under load is rerun
with nothing else running, and the rerun is the one reported.
