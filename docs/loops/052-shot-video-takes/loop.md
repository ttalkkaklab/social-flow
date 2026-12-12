# Shot video takes: every shot of one episode, rendered and read against its card

Date: 2026-12-12. Classification: rendered-output evaluation with plugin improvement (evaluator and optimizer).

## Target

Verbatim, from the user:

> 완료되면 ep3 의 이미지도 지금 플러그인 구조에 맞게 다시 생성하고 영상까지 전체 샷을 생성해서 적대 평가해서 95점이 넘일때까지 플러그인 개선하고 영상을 다시 생성해줘.

The episode is `ep03-sixth-red-dot` of the channel `isekai-minimap`, raised to the shot-video contract
of [loop 051](../051-shot-video/loop.md). Every generated shot gets its start image from its own staged
frame and its own video call. Fresh readers then try to show that a take does not do what its card
says. What they find is fixed in the plugin where the plugin caused it, and the affected pictures and
takes are made again.

## Exit gate

A score above 95 with no P0 defect. The standing limit of five video attempts for each shot holds, so
a shot that has used its five keeps its best take and is scored on it.

## Frozen rubric

Written before any take of a shot-video board was watched. `N` is the number of generated shots on
the board at the round. A shot is judged on its selected take, cut to the card's `edit.in` and
`edit.out`, or to its first `duration` seconds where the card chooses none. A shot with no completed
take fails criteria 1 and 4 to 9.

| # | Criterion | Weight | A shot passes when | Evidence | P0 |
| --- | --- | ---: | --- | --- | --- |
| 1 | Its own call | 10 | its selected take comes from a job whose record names that shot as its part and whose request holds that one shot, with five attempts or fewer, or a recorded exception the user gave | job records, plan manifests, approval record | a take recorded for a call that was not made; an approval the user did not give |
| 2 | Its own inputs | 10 | the saved request holds its start image, pictures of people the shot shows and of nobody else, its speaker first, the voice of its speaker and of nobody else, its camera work, its three states and its line, and no other shot's direction | the request body kept beside the receipt | no |
| 3 | The start image is the card's opening | 15 | the start image shows the people the card shows and no others, each on the side the staged frame puts them, at the staged frame's size and viewpoint, with the stated props in the stated hands, in the stated place, and no letters other than words the card quotes on a prop | start image beside the staged frame and the card | no |
| 4 | The take opens on its start image | 10 | the first second keeps the start image's people, sides, size and viewpoint | frames at 0, 0.5 and 1 s | no |
| 5 | Camera work | 10 | inside the cut the take shows the stated camera work: a move in the stated direction that reaches its landing and holds, or a held frame with no drift, and no cut inside the take | six frames spread over the cut | no |
| 6 | Action and closing state | 10 | the stated action happens in its order inside the cut, the last frame of the cut shows the closing state, and nothing is added that changes the story | the same frames and the card | no |
| 7 | People and things stay themselves | 10 | no face, wardrobe or prop changes against the start image, and nobody appears or vanishes unless the card says so | the same frames | a subtitle, caption, watermark or other type on a selected take |
| 8 | Speech | 10 | a speaking shot says its line once, word for word by a speech transcript read against the board's line without punctuation, with the speaker's mouth moving and no other; a silent shot has no speech | transcript, frames across the line | a selected take that says other words than its line |
| 9 | The cut | 10 | counted over the straight cuts inside scenes: screen sides, eyelines, wardrobe, props and light carry from the last frame of the outgoing cut to the first frame of the incoming one | the two frames side by side | no |
| 10 | Other boards and the gate | 5 | all or nothing: after the round's plugin changes `cd server && HOME=$(mktemp -d) npm test --silent` exits 0 and the five replays of unmarked boards against the base build `8a191247` differ in no line | commands and exit codes | the suite fails |

Award: criteria 1 to 8 give weight × (passing shots / N), criterion 9 gives 10 × (passing cuts / cuts
inside scenes), each to one decimal. A criterion a reader could not check for a shot counts as a
failure of that shot and is listed.

Two readers read each scene without seeing each other's result. A shot passes a criterion when both
pass it. Readers get the card, the staged frame, the start image, frames of the take, the transcript
and the saved request, and none of the author's notes.

## What this does not measure

Whether a voice sounds like its character, the quality of scene sound and whether music plays under
a take: the readers see frames and read a transcript, and nobody listens. These are reported as not
measured. Likeness is read from the start image and the frames, not measured against the character
sheets by a model.

## Changes before the first round (2026-12-12)

The user redirected the work four times while the board was being directed, and two defects surfaced
when the first pictures and takes were made on a bench copy. None of these has been scored.

| Change | Why | Evidence so far |
| --- | --- | --- |
| A shot's call is sized from its lines, or from a longer staged action stated as `duration`; no length is required, the raise divides no shared call length, and `story_shot` `duration: null` removes a typed one | The user: typed lengths make the model speed a line up, slow it down or fill the time with silence and odd business. On the board as raised 77 of 104 shots rendered at H3's shortest clip (124 frames) as typed and 101 would with nothing typed; the typed number lengthened fourteen spoken takes past their lines | Two bench takes of 5.17 s: the stated action filled each take; one transcript read "자 한 잔 받게." once, at 2.5 s and 3.9 to 5.0 s |
| A staged shot's start image is painted over its staged frame (`staged-frame-prompt.js`) | The earlier request composed the picture again in 7,000 characters; the first GPT Image 2 picture was wider than its staging and showed the action already under way. A stand-in's colour named in the request came back as clothing, so stand-ins are named by place | Three pictures read by eye against their staged frames: three people at a table, a hand insert, six people at a gate in a wardrobe change |
| A shot's call and its camera review read the action from the shot's three states; cue sentences an earlier call left on performance events are not sent | A cold camera review found the old cue on a re-directed shot and could not tell whether a call would read it; in the composed prompt of 92 of 104 shots the cue repeated the action | Unit test on the card a call reads |
| The picture's recorded basis is computed for the card in the board's list | Every `shot_reference` picture recorded on this board read stale at `video_plan` (`shot_image_stale`), because the writer hashed a card copy the scene direction lookup did not find | Regression test; three bench pictures plan |
| A shot's call references the people whose heads its start image shows (`visual.locationFrame.headed`, recorded from the staged frame); a frame with nobody's head is sent neither the scene's axis nor its continuity and is told to keep its framing | Two bench takes of a hand insert opened on a wide frame with the scene's other people: the first request carried the hand's owner as a face picture and the scene's screen sides, the second still carried the continuity sentence that names everyone | Unit test; a third take of that insert is the check |
| A picture's record is checked against the stored card in its whole scene | After the call stopped reading cue sentences, the planner compared the record with the call's stripped view of the card and read the picture as stale | Planner tests; bench plan |
| `video_execute` names a missing spending record (`video_authorization_required`) | It threw a schema error on an episode with no `PRODUCTION.videoAuthorization` | Bench run |
| Review page: three labelled rows of square icons on a shot (camera, acting, call), the scene's cast as profile squares, pictures before the opening text | The user asked for each; the two rows mixed scene rules with shot attributes by the tool that wrote them | Rendered live page |

Amendment to the rubric, forced by the first change and written before any take was scored: "or to its
first `duration` seconds where the card chooses none" now reads "or, where the card chooses no cut,
to the whole take". A shot may state no `duration`, so the earlier wording names a number that need
not exist. For a shot that states a `duration` and chooses no cut the whole take is the longer
reading, so no shot is judged on less than before.

The picture model also changed at the user's word: every start image is drawn with GPT Image 2 at
medium quality (high for the pictures that display words). The saved video model is unchanged.

## Result

| Round | Shots | Score | P0 | Gate | Verdict |
| --- | ---: | ---: | ---: | --- | --- |

No round has been scored yet.

Stopped at the user's request on 2026-12-12, before the storyboard stage completed. All thirteen camera reviews
read `ready` and the opening review passed (editorial risk 0 of 40 points), but the independent reader's third
reading was still running when the loop stopped. No start image or take of the raised board had been made. Two
defects found on the way are fixed. The opening review read a shot-video board's stated `duration` as timing and
ignored the director's witness (`opening-review.ts`). A clause in which the subjects move toward each other, such as
"circle each other", was read as camera direction (`video-prompt.ts`).
