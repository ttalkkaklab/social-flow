# Pilot — insight-04 scene 4 (staff room), Codex built-in image tool

Scratch copies under `/Users/zeans/Documents/social-flow-pilots/044-location-composition/` (ws-old: no set; ws-new: the staff-room set built with three.js, blocking bound).
Protocol and its run-2 changes: `/Users/zeans/Documents/social-flow-pilots/044-location-composition/PROTOCOL.md`. Score: location-guide.js compare() of each picture against the
ws-new guide of the same shot. Score validity: [validity.md](validity.md).

## Run 1 — invalid comparison (kept for the record)

The s0034 and s0036 guides framed one person while the shot cast and the prompt held two, so both arms drew from the
words; the guide-lane prompt also handed crop and screen placement back to the words. Old s0044 hung and was stopped.

| shot | old | new |
|------|-----|-----|
| s0034 | 0.246 | 0.150 |
| s0036 | 0.004 | 0.078 |
| s0044 | — (stopped) | −0.037 |

Pictures and requests: `/Users/zeans/Documents/social-flow-pilots/044-location-composition/run1/`.

## Run 2 — after the cast-framing and prompt-authority changes (iteration 1)

| shot | old | new | new > old | overlay (new arm) |
|------|-----|-----|-----------|-------------------|
| s0034 | 0.193 | 0.272 | yes | teacher at the left and Jin-su bowing at the right, inside their outlines; old arm has the sides swapped. The teacher faces the lens where the guide shows his back. |
| s0036 | 0.064 | 0.025 | no | the same picture as the old arm: the teacher left, Jin-su right as the words say; the guide's camera (Jin-su large in the foreground) is not taken |
| s0044 | −0.063 | −0.024 | yes, both near chance | the same picture as the old arm; the teacher's head sits left of the outline and the guide's close desk-corner camera is not taken |

Sheets (guide | old overlay | new overlay): `/Users/zeans/Documents/social-flow-pilots/044-location-composition/run2/overlays/sheet-s0034.jpg`, `sheet-s0036.jpg`, `sheet-s0044.jpg`.
Score table: `/Users/zeans/Documents/social-flow-pilots/044-location-composition/run2/scores.json`.

Reading: the image model followed the guide's people sides in one shot of three; in the other two the new arm drew
the old arm's picture, so the text and the place picture outweighed Image 1. Pictures, requests and scores: `/Users/zeans/Documents/social-flow-pilots/044-location-composition/run2/`.

## Run 3 — placement measured from the set camera, stated in words (iteration 2)

Tuned on two other staff-room shots first (`/Users/zeans/Documents/social-flow-pilots/044-location-composition/dev/NOTES.md`): dropping the framing words made the pictures
worse; adding the placement sentence put both people inside their outlines on both development shots, where the
current prompt had them swapped. Run 3 adds only that sentence to the new arm; the old arm's prompts are byte-identical
to run 2.

| shot | old | new | new > old | overlay |
|------|-----|-----|-----------|---------|
| s0034 | 0.170 | 0.109 | no | new: the teacher at the left edge in profile facing right and Jin-su bowing at the right, each inside their outline; old: the two swapped. The new picture's camera is wider than the guide's corner camera. |
| s0036 | −0.084 | −0.073 | within noise | both arms draw the same layout (the story sentence fixes the sides); both heads near their outlines; neither takes the guide's close foreground camera |
| s0044 | −0.148 | −0.144 | within noise | the same picture in both arms; the teacher's head sits left of the outline in both |

Resample noise: the old arm's identical prompts moved between runs 2 and 3 by 0.023 (s0034), 0.148 (s0036) and 0.085
(s0044), larger than the run-3 gaps of 0.011 and 0.004 in s0036 and s0044. Measured by the score, run 3 shows no shot
where the new path beats the old; by the overlay, one of three (s0034), and in the other two both arms already draw
what the story sentence fixes.

The whole-frame score is near chance on these people-filled frames. A room-only variant was tried and rejected
([validity.md](validity.md)): it ranked the swapped development pictures first, because a real body hides more room
than its proxy. People are judged on the overlay.

`shot_image complete` returned errors in the pilot copies because the copied board carries its own
`scene_location_conflict` errors in scene 1 (the classroom shots), which refuse every board write; the composition
check ran and printed its result, and nothing was written to the copies' boards. The automated test records the check
on a clean board (location.test.mjs, "without Blender …").

Sheets: `/Users/zeans/Documents/social-flow-pilots/044-location-composition/overlays/sheet-s0034.jpg`, `sheet-s0036.jpg`, `sheet-s0044.jpg`; scores: `/Users/zeans/Documents/social-flow-pilots/044-location-composition/scores.json`.

## Run 4 — amended criterion 3: each person's head against their guide head circle (iteration 3)

Measure and rule: [loop.md, "Amendment to criterion 3"](loop.md). Scripts: `/Users/zeans/Documents/social-flow-pilots/044-location-composition/heads/heads.swift` (Vision head
centres, annotation), `heads.mjs` (guide head circles from the shot's set camera; numbered, unnamed detections),
`judge.mjs` (verdicts from identity labels). Gate on the development pair before run 4 (`heads/dev/`): swapped
pictures fail (s0040 A 10.3r / 8.4r; s0045 A 11.2r / 5.6r), in-place pictures pass (s0040 C 1.35r / 0.78r; s0045 C
1.35r / 1.03r). Diagnostic on run 3's new pictures, seen before the tolerance was written: s0034 fail (teacher 2.63r,
the guide cut his head at the frame edge), s0036 pass, s0044 pass.

Code change for run 4: a shown person near the lens keeps their whole head in frame (the lens widens; s0034's guide
35 → 29 mm, the teacher's head from 3% to 10% across). Both arms, 2 pictures each, generated once
(`/Users/zeans/Documents/social-flow-pilots/044-location-composition/run4/`, log `run4/generate.log`; old s0034-a came back 1536×1024, the rest 16:9).

Identity labels by the author (`heads/run4/labels-claude.json`), distance in head-circle radii, pass ≤ 1.5:

| shot | new a | new b | counts | old a | old b |
|------|-------|-------|--------|-------|-------|
| s0034 | fail: teacher 2.01, Jin-su 1.94 | fail: teacher 1.53, Jin-su 1.60 | no | fail (swapped: 10.5 / 8.5) | fail (swapped: 10.4 / 8.9) |
| s0036 | pass: 1.04 / 0.94 | pass: 1.11 / 1.12 | yes | fail: teacher 1.66 | pass: 1.30 / 1.03 |
| s0044 | pass: 0.64 | pass: 0.80 | yes | pass: 0.78 | pass: 0.82 |

Two of three shots count. In s0034 the new arm puts both people on their guide sides in both pictures (the old arm
swaps them in both), but draws the teacher's head higher and Jin-su larger than the guide's camera, so both heads sit
just outside the tolerance; Jin-su's authored bow also moves his head off the upright proxy's. Sheets (new a | new b /
old a | old b, guide head circles in the people's colours, numbered Vision heads): `/Users/zeans/Documents/social-flow-pilots/044-location-composition/heads/run4/sheet-s0034.jpg`,
`sheet-s0036.jpg`, `sheet-s0044.jpg`.

### Why s0034 cannot count under the amended rule (analysis after run 4, no new pictures)

- The bow. s0034's prompt asks for the opening frame "Jin-su … bows deeply toward the PE teacher"; the guide's proxy
  stands upright, and the head circle is the upright head. A 45° bow at the hips moves the head centre of a 1.85 m
  person about 0.5 m forward and 0.2 m down, about 3 and 1.2 head radii (radius 0.09 × height). Turned three-quarters
  toward the camera and facing screen-left, about 2 radii of that lands on screen to the left and below. Run 4 shows the
  sideways part: Jin-su's head sat 1.4–1.7 radii left of the circle in all four pictures, both arms. So a picture that
  draws the authored bow cannot put his head within 1.5 radii of the upright head, whatever the camera or the words.
  Moving the proxy into the bow needs a pose in the blocking, which the set contract does not have (new scope).
- The subject's size. The view's crop asks for Jin-su waist up, but the guide holds both people: Jin-su stands 3.9 m
  from the lens with the teacher at 2.3 m, so his waist-to-head-top lines span 28%–64% of the frame height (a third of a
  waist-up crop) at 29 mm. The model drew him larger, as the words ask. The other two-person shots hold their subject at
  38%–59%, and pass. The guide's cast framing and the authored crop pull apart when a shown person stands between the
  lens and the subject; nothing reports it yet.
