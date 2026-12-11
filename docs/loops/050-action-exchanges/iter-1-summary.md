# Iteration 1 summary

Score 93, verdict FAIL, P0 1. Objective gate: exit 0 (1687 of 1687).

## P0

1. Capability 2 (detection). The English word list missed ordinary fight wording, so a board write with no
   `stagedAction` decision was accepted for: "gives the guard a slap across the cheek", "A hard blow to the jaw drops
   the guard", "throws the guard onto the table", "hurls the vase at the guard", "flips the guard over her shoulder",
   "pushes the guard hard", "body-checks the guard into the wall", "grabs Mina by the throat and squeezes", "chops the
   guard on the neck", "puts the guard in a headlock", sound "A fist smacks flesh" and "The goalkeeper dives and saves
   the penalty".

## Fix directives carried into iteration 2

1. Widen contact detection in `skills/storyboard/references/action-exchanges.js`: verbs at a person (push, flip,
   throw or hurl with a person noun, body-check, chop, headlock, a grab by the throat) and blow nouns (a slap, a blow,
   a punch, a kick). Keep `OWN` and the quote stripping.
2. Add those sentences to the detection case in `server/test/action-exchanges.test.mjs`, and read the held
   `action_decision_required` scenes on the live boards for false positives.
3. Rerun the replay and the gate.

Verifier's recommendation, taken up because a word list alone cannot close the class: a signal that does not depend on
English words. Iteration 2 adds a board version marker; on a board that carries it, a scene's video direction states
`stagedAction` true or false, and `shot_image` and `video_plan` refuse a scene with no decision. Older boards keep the
word list and the held/reported behaviour.

## Notes from the report

- Renaming beat keys leaves orphaned cards; the write reports them and `shot_image` and `video_plan` refuse
  (`action_shot_missing`).
- The board-write path of `scene_part_action_split` was not reached by the verifier's probe (`camera_review_required`
  came first). The probe kit names `reviewCamera(dir)` for the next round.

## Files touched in iteration 1

`skills/storyboard/references/action-exchanges.js`, `server/src/storyboard.ts`, `server/src/video-routing.ts`,
`server/src/shot-image-basis.ts`, `server/src/scene-video.ts`, `server/src/scene-prompt.ts`, `server/src/h3-scene.ts`,
`server/src/msr-opening.ts`, `server/src/tools.ts`, `server/src/episode-authoring-tools.ts`, `server/src/cover.ts`,
`skills/_shared/scene-references.js`, `skills/_shared/scene-cast.js`, `skills/storyboard/references/scene-parts.js`,
`skills/storyboard/references/split-reference-scenes.js`, the storyboard template, the skill and agent guides,
`CLAUDE.md`, `server/dist/`, and the tests `action-exchanges`, `storyboard`, `video-routing` and `cover`.
