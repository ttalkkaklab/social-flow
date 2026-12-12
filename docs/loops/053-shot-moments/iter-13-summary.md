# Iteration 13

Keep the first moment as the shot opening. The action editor now refuses
a conflicting start before touching the file and explains how to change
the opening moment together with its guide. The general board writer uses
the same check on an edited opening.

The prompt and the production copy now use the same projected performance.
Store its signature behind a saved prompt. Replacing the shot with the same
text preserves that signature. The reader returns the existing draft with a
refresh flag when the performance changes. The planner, approval path and
dispatcher reject that stale draft. A revised draft rebinds the current
performance. Tests use the public shot and prompt tools, pass the refreshed
text to a mock adapter and check the new action and final state on the wire.

The cut check also recognizes an explicit insert heading in an action or
saved direction.

The full suite passed 1,767 tests in 90 suites. The skill checks, installation,
local review pages and 17 further checks passed.
