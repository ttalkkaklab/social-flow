# Independent verification 4

**92/100 · 1 P0 · Revise**

| Category | Score | Evidence |
|---|---:|---|
| Writing and evidence | 33/35 | Shared authoring guidance. Misordered speech, simultaneous payment, missing actions and a conflicting event key failed as expected. One listener mismatch passed. |
| Episode continuity | 20/20 | Immediate answers, inherited arcs and disputed source cues were exercised. Editing the preceding scenario made the successor stale. A quiet standalone ending passed. |
| Independent interpretation | 15/20 | Blind packets exclude intent. A translated payment followed by a walk passed. Reversed or reused citations lost support. An invented quote was disputed. See the false credit below. |
| Tools and review experience | 14/15 | Schema, bundled fields, draft preview, Korean handoff and exported evidence checked. The legacy loop display suppresses empty notices but does not reconcile conflicting historical links. |
| Regressions and scope | 10/10 | All 11 isolated story promise tests passed. A legacy fixture returned `not_recorded`. Only disposable text projects were used. |

**P0 — Explicitly changed listener receives support.** Use the final mixed action and dialogue fixture in `server/test/story-promises.test.mjs`. Set scenario expression to `mixed`, supply its premise, viewer experience, message and ending reason, and set `voice.to` to `audience`. Authoring reports zero violations. Complete the board with the line between the fare and the payment. Change only its performance event's `to` from `audience` to `unidentified` and submit the cited comparison against the new board revision. Both completions return `linked` and `supported` with zero findings, including for `plant:1`. Changing the listener to `self` correctly produces a dispute. In `scenario-continuity.js`, `matchesSpeech` treats an unidentified listener as a wildcard here. The writing contract explicitly distinguishes a viewer address from an unknown in-world listener. This is a checkable contradiction in the recorded performance.

The score covers planned evidence. Offline links were inspected in source and export data. The coordinator owns the full suite and lint.
