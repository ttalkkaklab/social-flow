# Round 23

The gate stopped after 1,742 passes out of 1,744. No independent review. The complete clean install passed 66 offline MCP cases.

## Fix directives

1. The isolated ASTRA runtime ships storyboard helpers without the channel folder. Move the common detail-crop predicate to shot-view.js so video-prompt.ts can use the same logic without introducing an install dependency. Rebuild and rerun the unchanged installed capture test in shot-continuity.test.mjs.
2. A separate Chrome profile cleanup at cover.js 407 returned ENOTEMPTY. Repeat the unmodified cover test and the full suite without concurrent media probes. Keep cover behavior outside this change.

ASTRA_LOOP_RESULT: score=0 verdict=FAIL p0=1 iter=23
