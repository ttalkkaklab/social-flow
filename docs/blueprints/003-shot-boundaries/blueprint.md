# Shot boundaries and required video inputs

## 1. Outcome

Keep the scene as the unit of continuous story. Give each speaker turn, spoken sentence and editorial change of camera setup its own shot boundary. Bind every resulting shot opening to an image input used by the selected video operation.

## 2. Current behavior

The shot tool in server/src/tools.ts permits several lines by one speaker in a held frame. The board writer in server/src/storyboard.ts already completes pictureBeats in order. The scene compiler in server/src/scene-prompt.ts rejects mixed speakers. The operation rules in skills/storyboard/references/scene-video-inputs.md allow surplus compositions to remain in the board for review. A board with a picture for every shot can therefore still produce a request that omits some of them.

## 3. Boundary decisions

Walk performed actions and audible words in playback order. Open a new shot before another character speaks, before another complete sentence begins, or at a cut to a new setup. Apply all three to dialogue, narration, off-camera speech and inner thoughts. Coincident boundaries produce one cut. A silent shot has zero sentences. A line of several sentences retains one source identity and plays once across its ordered sentence cards. A sentence stays whole on one card: a view change waits for its end or becomes a continuous move (2026-12-09).

Treat a reverse, insert, or cut from a frontal view to an overhead view as a new setup. A continuous pan, orbit, focus pull or zoom can retain one setup and use additional guides. If a one-take instruction conflicts with a mandatory cut, surface the exact conflicting sentence or setup at authoring.

## 4. Sentence budget

Propose a three-second target and a four-second split threshold for estimated spoken delivery including deliberate pauses. These are initial editorial settings, independent of the scene's guide-image density. Use measured reference delivery when available, then the existing language-aware estimate. Expose the estimate source. For an uncalibrated language near the threshold, request an author timing estimate before accepting the result. Keep authored durations on the scene or part.

Segment by board language and check against authored utterance boundaries. Dialogue fields can contain several sentences, and several records can form one sentence. Handle abbreviations, decimals, quotations, ellipses and punctuation-free speech. A long sentence stays on one card, whatever its length. Refuse a write that leaves part of a sentence on a card (`shot_sentence_split`). Report a card already split on the board, since its media may be cut to it.

## 5. Board contract

Use pictureBeats and stable shot IDs. Extend the existing bindings with a stable source sentence ID, an ordered text span for each fragment, a setup ID, and boundary reasons (speaker, sentence, setup, or an authored visual beat). Resolve spans against the source revision. Link each required opening to the shot and its referenceImage or existing opening anchor. Mark additional guides as required when a reveal or camera landing depends on them. Preserve identity, location, screen side, prop ownership and lighting across cuts.

## 6. Authoring sequence

Analyze the approved scene, preview the ordered boundaries, then upsert picture beats and use completeScene to fill missing cards. Validate the final dialogue and camera direction after assignment. Invalidate affected image and video bindings after edits to the represented setup, cast, action or source spans. A repeated run on the same revision retains IDs, cards and valid images. Apply repairs atomically against the expected board revision.

## 7. Image production

Generate an opening composition for each shot using the built-in Codex image tool and the established references. A scene opening can satisfy its first shot. Preserve a deliberate matching composition across consecutive sentence cuts while generating the new shot's exact starting state. Review the resulting file against its shot, cast and angle. Keep intentional still holds. Add intermediate guides where a reaction or result would otherwise be lost.

## 8. Request planning

Before drawing, estimate available input roles for the chosen operation after obligatory cast, voice, prop and endpoint reservations. After drawing, compile the exact adapter payload. Record for each required image its shot ID, local content digest, part, outgoing image field or uploaded asset ID, and its order in the prompt. An endpoint represents only the matching visual state. A character portrait cannot satisfy a shot opening.

Partition into contiguous parts of the same scene at an existing cut if a mandatory input would be omitted. Recompile each part with its own reservations, opening and closing continuity. Single-opening operations can require one call per shot. If a single shot still exceeds the available roles, report the shot, missing role and operation before submission. Preserve exact native speech order and delivery across parts with the separate episode speech engine set to none.

## 9. Readiness and delivery

Report planned, drawn, inspected, bound and submitted status per required image. Verify the compiled request against the board revision and the submitted request against its plan. Retain the request receipt and verify its origin is https://genai.astravision.co.kr. A receipt establishes submission. Inspect rendered footage separately for actual cut order, angle, visible subjects and native speech. For legacy boards, allow inspection and preview proposed repairs before regenerating affected media.

## 10. Acceptance cases

- A says two sentences on camera. B answers from off camera as the view cuts overhead. Expect three shots, three inspected openings and one cut at the simultaneous speaker and setup change.
- An off-camera line continues across a cut to a silent hand insert. Expect two openings and exact source-text coverage without repeated speech.
- A silent orbit followed by a cut overhead retains the orbit in one shot and starts a second shot overhead.
- Five required openings exceed a request with two available composition inputs. Expect contiguous parts with every required opening present in an actual image role, or a specific infeasibility before submission.
- A missing file, changed angle, duplicated stale reference or omitted middle opening prevents submission until repaired. Repeating completion or retrying a failed part preserves unaffected cards and jobs.
- Locked long dialogue, punctuation-free Korean and numerals containing periods preserve original words and order through boundary review.

### Implementation and verification

New story boards record `STORY.shotBoundaryVersion: 1`. A fresh video plan for a story-v2 board applies the contract in memory as well. Archived plan rebuilds use the contract attached to the approved plan. `storyboard_read.shotBoundaryFindings` previews violations, including the individual sentences when they can be identified. The director records the opening for each setup and uses `completeScene` to create missing cards. A continuous move can use a required intermediate guide tagged with its action or result.

The compiled plan's `requiredPictures` records the shot, image role, SHA-256 and adapter argument field. If the operation omits a required image, `shot_image_unbound` reports the shot, `splitBefore` and contiguous `shotGroups` when the scene has a cut available. The video production skill writes the part boundaries and each part's direction, then requests a fresh plan for each part. Existing boards and approved dialogue are never silently rewritten by a planning error.

Regression cases exercise a middle H3 composition, a missing required guide, an LTX shot image, Seedance endpoint capacity and separate Seedance part openings. Provider requests are tested with local fixtures.
