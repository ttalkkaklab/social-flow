# Production Order, Visual Direction, Slides & Style Directives

> Canonical domain directives extracted from [CLAUDE.md](../../CLAUDE.md). Precedence: later-dated directive wins.

## Contents

- [Scene sound and audience effects (user directive, 2026-11-21)](#scene-sound-and-audience-effects-user-directive-2026-11-21)
- [Production order (owner directive, 2026-10-19; checks removed 2026-10-31; cast gate 2026-11-01; mandatory background/composition stills and optional concurrent previz movies 2026-12-27)](#production-order-owner-directive-2026-10-19-checks-removed-2026-10-31-cast-gate-2026-11-01-mandatory-backgroundcomposition-stills-and-optional-concurrent-previz-movies-2026-12-27)
- [Checks removed for speed (user directive, 2026-10-31)](#checks-removed-for-speed-user-directive-2026-10-31)
- [Guided automation (owner directive, 2026-10-16)](#guided-automation-owner-directive-2026-10-16)
- [Style ban — report-style stative verbs (user directive, 2026-08-12)](#style-ban-report-style-stative-verbs-user-directive-2026-08-12)
- [Episode production choice (user directive, 2026-09-06)](#episode-production-choice-user-directive-2026-09-06)
- [Existing video reuse (user directive, 2026-09-12)](#existing-video-reuse-user-directive-2026-09-12)
- [Nothing is drawn over video — explanation is an HTML slide (user directive, 2026-09-05)](#nothing-is-drawn-over-video-explanation-is-an-html-slide-user-directive-2026-09-05)
- [Physical subjects use 3D objects (user directive, 2026-09-06)](#physical-subjects-use-3d-objects-user-directive-2026-09-06)
- [Choose the scene medium by purpose (user directives, 2026-09-06 and 2026-12-08)](#choose-the-scene-medium-by-purpose-user-directives-2026-09-06-and-2026-12-08)
- [Visual direction and charts (user directive, 2026-09-06)](#visual-direction-and-charts-user-directive-2026-09-06)
- [3D previz for generated cuts (user directive 2026-09-11; optional since 2026-10-18)](#3d-previz-for-generated-cuts-user-directive-2026-09-11-optional-since-2026-10-18)

## Scene sound and audience effects (user directive, 2026-11-21)

Use the video model’s soundtrack for sounds made in the scene, including room
tone and actions such as steps or water hitting a surface. Describe the source
and timing in the video sound direction. If that render mode cannot make the
sound, leave the effect out of post. Preserve the selected speech and music lanes.
Generate and mix separate effects only for a planned audience cue
(`sound.effects[].audience`), such as a restrained surprise hit or a tension rise.
The builder skips untagged scene effects and uses only the music-off flags from
legacy `sfx.tsv`. See [Model-aware effects](../../skills/produce/references/video-sound.md).

## Production order (owner directive, 2026-10-19; checks removed 2026-10-31; cast gate 2026-11-01; mandatory background/composition stills and optional concurrent previz movies 2026-12-27)

Project setup must be ready before any episode authoring. A new episode then runs in this order:

1. The cast, then the story.
2. The storyboard.
3. Sets and props built in Blender at the highest quality.
4. Blender staging stills and contact sheets (`clips:"none"`), showing opening, middle and closing frames for every shot. Mannequins and grey sets are enough here.
5. Edits to the board while reviewing the contact sheets and review page. Optional Blender previz video (`clips:"all"` or `"moves"`) runs only when the owner explicitly asks for it, concurrently per shot in separate sessions on v2 shot-video boards.
6. Photoreal checks of outfits, props and backgrounds (including real place panels for every filmed zone).
7. Shot images (requiring both the shot's current Blender composition PNG and its real background panel) and video.

The owner says yes twice, to the staged board/sheets (5) and to the looks (6). The storyboard, opening and camera
reviews of the board run once after step 6, after a new story read if the edits changed the story. An unattended run skips the two questions, keeps the reviews
and reports both checks as not yet seen by the owner. Episodes started earlier keep their order. Explicit text-only requests stop at text, but the
episode cast comes first even then: `story_sequence` refuses to start a board inside an episode,
and `story_scene`/`story_shot` refuse to continue a story-first one, until `storyboard/cast.json` names its characters, each with `assets/characters/<id>/identity.md`
and, unless the entry is `voiceOnly` (a narrator who is never seen), its face, front and back
sheet panels (`cast_required`, `cast_source_missing`, `character_panel_missing`). Other missing
images are reported, and missing panels are made with `character_panel` under spending
authorization, never skipped or generated without it. Present the scenario before detailed text authoring; presentation does not
add an approval pause. Use the bundled storyboard HTML. Delegated authors use the same
order and deliverables. See `skills/_shared/production-workflow.md`.

## Checks removed for speed (user directive, 2026-10-31)

The story tools enforce story order, cast readiness and the primary hook contract. Since 2026-12-24
(user decision) a saved shot can still be corrected while the story stage is open. Once a story has been
approved, new scenes and shots can join its board while the story is being edited. Prompts, shot images
and video wait for the story and storyboard reviews.
`production_workflow` is an optional progress record:
stages complete in any order. Image and video plans, storyboard
writes, Blender renders and assembly no longer wait for workflow stages, independent
full-episode reviews or reviewed media. The current storyboard animatic is required at director handoff and before shot images. `storyboard_apply` protects board
readability, story order and the primary hook. `storyboard_check` runs editorial checks on request.
Full-episode review-context, review-camera, review-cut-images and review-cut-videos run
only when the user asks. Spending limits, generation authorization, adapter input validation,
`video_prompt_language`, `msr_character_limit` and the voice-lane rules stay. Episodes
started earlier keep their order.

## Guided automation (owner directive, 2026-10-16)

CTA checks are removed. Creative structure, writing style,
camera direction, review scores, frozen stamps and subjective quality belong primarily
in skills as guidance, not automatic execution gates. Continue authorized work with honest findings and
`not_reviewed` or stale evidence instead of manufacturing a passing review. A user
who explicitly requests a quality-improvement loop still gets that loop; its score
does not become a prerequisite for unrelated tool execution.

Keep the minimum contracts required to execute: readable inputs, stable references,
supported adapter payloads, usable media, finite timing, concurrency and actual
spending limits. Existing authorization persists. Quality warnings do not require a
new approval: video and visual-plan findings at assembly (2026-09-14) are shown with
the output and kept in the build record, and authorized assembly proceeds without
fabricated PASS reviews or a second question. This
does not expand the requested artifact into paid generation, external uploads or
publishing that the user has not authorized. Prefer the skill's practical guidance
over mandatory metadata and arbitrary checker thresholds.
[README.md](../../README.md) is the source of truth for structure, skills, and the MCP tool list.

## Style ban — report-style stative verbs (user directive, 2026-08-12)

Don't close sentences with Korean endings of the
**남긴다 · 갈린다 · 나뉜다 · 남는다 · 남습니다 · 나뉩니다 · 갈립니다 · 남깁니다**
family. Wrapping a phenomenon up in a single verb is narration-style prose — an AI tell.
Name the subject and write concretely instead — "근거를 남긴다" → "근거를 적어 둔다",
"추천이 갈린다" → "미용실마다 다른 색을 권한다", "둘로 나뉜다" → "두 갈래다".

Apply D8 wherever this project calls for authored Korean prose, including content
copy and replies to users. `check-style.py` flags D8 as an S1 finding on content copy.
S1 findings are suggestions (2026-10-18). Run this scan when writing or editing a doc:

```bash
python3 - <<'PY'
import re, os, glob
pat = re.compile(r'남긴다|갈린다|갈렸다|엇갈린다|나뉜다|(?<!살아)남는다'
                 r'|갈립니다|나뉩니다|(?<!살아)남습니다|남깁니다')
roots = ['skills','agents','server/src','docs'] + glob.glob('data/*/growth/*/growth-plan.md')
files = ['README.md','CLAUDE.md']
for r in roots:
    if os.path.isfile(r): files.append(r); continue
    for dp,_,fn in os.walk(r):
        files += [os.path.join(dp,f) for f in fn
                  if f.endswith(('.md','.html','.ts','.js','.sh','.py'))]
for p in files:
    if 'korean-style.md' in p or 'check-style.py' in p: continue   # rule source of truth · fixtures
    s = open(p,encoding='utf-8',errors='replace').read()
    for m in pat.finditer(s):
        print(f"{p}: …{s[max(0,m.start()-40):m.end()+15]}…".replace('\n',' '))
PY
```

`growth-plan.md` (the standing authorization) is in the scan — it's our prose, reread
every tick. `growth-log.md` and `state.json` are not (past records, and they hold
reviewer quotes). This section quotes the banned forms, so it's normal
for the scan to flag it.

The rule's source of truth is `skills/platform-guide/references/korean-style.md` §D8.
Exceptions: `살아남는다` (a different verb), conditionals (`나뉜다면`), spoken past
tense, and imperatives (`남겼어`·`남겨 둬`).

## Episode production choice (user directive, 2026-09-06)

New episodes follow the six-ratio contract in `skills/storyboard/references/production-mode.md`
and persist `renderRatioVersion:1`. The episode's ratio is the saved `production.mode` in
`.social-flow/models.json`; only when no value is saved does HITL offer the six choices, with
first-pass and retry-inclusive video costs, model, resolution, audio setting, explicit budget cap
and exclusions. Persist the choice in `window.PRODUCTION`. The ratio is a planning target and
the cost ceiling: the band's upper bound and the budget are enforced, the lower bound is not,
and fewer generated cuts than the target is reported, never padded with unneeded video.
Legacy approvals without that version count new cuts, rounded up; exclude reused clips, supplied
recordings/stock clips and the shared outro.
Explicit episode choices override the old 1–2 clip cap and optional-hook default.
`hook_only`, `stills_only` and `hybrid` are legacy production-mode ids for resumed boards only.
Bind approval to the final cost quote. Resume an unchanged approval.
The visual style is the saved `style.preset`; only when none is saved, ask once at project
setup for one of the visual-style presets — cinematic-miniature,
photoreal live action, webtoon, claymation, paper-cutout, ink-wash, toon-3d (added 2026-09-08
from the Shorts style survey) or arcade-2d (added 2026-09-09, a hand-painted 1990s arcade game
frame with no HUD) — and apply that choice to every new source/end image and video prompt in
either mode.
Follow `skills/storyboard/references/visual-style.md`; production mode never chooses the art style.
For cinematic-miniature only, full_video follows the spatial-explainer reference `LQZjvQ5W2ck`: consistent miniature/cutaway/
realistic materials, stable geography, deliberate camera moves and visible physical changes.
Its branch overrides the older HTML-only explanation and generated-shot cap clauses below. It
does not relax facts, voice, budget, publishing approval or the ban on
marks over video. Read the production-mode and full-video contracts linked from the skills.
Quality is reviewed against source images and actual clip playback, with asset-bound evidence;
a metadata pass alone is not proof of visual quality. Never hide a failed clip with a still,
HTML fallback, looping or freeze padding. The builder validates the approved video manifest.

## Existing video reuse (user directive, 2026-09-12)

Existing clips at 720×1280 portrait or 1280×720 landscape are eligible for reuse.
The final 1080p canvas is an output size, not a minimum for imported source files.
Measure hashes and duration locally and inspect playback to fill missing import records;
never invent provenance or reviews. Follow the `visual.reuse` contract in scenes-schema.md.
A missing legacy record or a 720p source does not authorize paid regeneration. Prefer
existing clips and local edits; a reuse-only episode has $0 new video generation cost.
New generations follow the explicitly selected model resolution, including 720p.

## Nothing is drawn over video — explanation is an HTML slide (user directive, 2026-09-05)

This is an absolute content rule: no marks and no type of any kind over a moving picture.

- **Nothing is drawn over video.** No arrow, route, X, ring, hatch, bracket, dot, label or
  callout goes over a generated clip, a motion background, a b-roll, a quote clip or a
  recording. Delivered video is subtitle-free, including speech (2026-10-17); a subtitle the
  user asks for is a separate SRT file, never type on the picture. The footage treatment
  (`treatment:"footage"`, 0.47–0.53: one clip per sentence under drawn marks) is retired —
  `check-scenes.js` and `check-slide.js` reject it.
- **A cut that needs an arrow, a figure or a principle is an HTML slide, not video.**
  `shot.infoType` timeline · statistic · principle, and any beat that would need something
  pointed at on the picture, are `kind:"diagram", motion:true, treatment:"editorial"` on the
  studio stage, with a rendered object when a thing is the subject. The quality bar is
  `skills/storyboard/examples/reference-slide.html` — lit slabs, a
  cyclorama, a baked object whose movement is the sentence, one accent, values that count
  while the sentence runs. Those slides sit outside `html_plate_max`, and the static-ground
  clock runs per reveal group on them.
- Video carries essential continuous action with no drawn explanation marks. Mood, place and
  people use still-camera motion when that conveys the cut.

## Physical subjects use 3D objects (user directive, 2026-09-06)

- Choose the shot's purpose first. People, mood and place use a high-quality still with a
  deliberate camera move. A person or physical noun alone does not require a 3D explanation.
  Match camera direction to the actual cut: introduce a face with focus-in, inspect an object
  then a face with rack focus, approach a detail, or pull back to reveal context. Foreground
  reveals and parallax require prepared layers and a clean background. Do not cycle effects
  by shot number. Record the subject, focus regions and reason in the shot plan.
- Principles, quantities, mechanisms and explanatory situations use HTML motion scenes.
  Depict physical things as recognizable, articulated 3D objects: a cart has wheels, an axle,
  a bed and a load. Labelled boxes are not substitutes. Abstract quantities may use bars.
- Give explanatory scenes a relevant environment, such as a workshop, office or supply depot.
  Plan foreground, floor and background together; black or a solid colour is not the default.
- When a narrated person helps explain the action, include a cute, authored 3D doll character
  in the same material, lighting and perspective as the objects and environment. Animate its
  relevant gesture and contact with objects. Characters are optional when objects explain it.
  A realistic character painting with separately overlaid 3D props is not this treatment.
  Prefer an acted task with anticipation, contact and release: move a piece, stamp a document,
  or pull a cart. Head bobbing and waving alone do not explain object manipulation.
- Use real mesh objects with 3D illustration or photoreal materials for new physical subjects.
  Follow `skills/storyboard/references/mesh-objects.md`; the offline runtime consumes GLB and
  articulated mesh assemblies. Flat disks, labelled boxes and moving cutouts cannot substitute
  for a physical mechanism. Abstract quantities can still use bars, type and relationship lines.
- Keep explanatory marks sparse. Character action scenes default to no drawn marks. Preserve
  useful part labels on mechanism scenes, one at a time with a short timed appearance, a small
  anchor and a legible line. A mark needs a reason beyond decoration; remove duplicate labels.
- Use `h.mark.arrow` for smooth curves with a small head following the path. Pen strokes are
  an explicit stylistic choice. Keep the object, arrow and type readable together.
- Render subject motion at the final capture frame rate. Inspect full playback and random
  seeks, including group boundaries. A schema pass alone does not establish visual quality.

## Choose the scene medium by purpose (user directives, 2026-09-06 and 2026-12-08)

This replaces the older mandatory-video hook and fixed editorial-cut quotas.
Use `skills/storyboard/references/render-routing.md` before choosing any assets.
Write the production mode once in `STRUCTURE.scenes[].render`. Shots and generation parts inherit it. Give the reader the viewer purpose and a scene-specific reason. Supported modes include
`still_camera`, `character_html`, `object_html`, `data_graph`, `motion_html`, `generated_video`,
`editorial_html`, or `stock_video` (a free stock or archive clip with its `visual.license` record, 2026-09-07).
People mentioned in narration do not automatically need 3D characters; incidental numbers
in a mechanism do not automatically need a graph. Choose the information the viewer needs.

The hook follows the same process. `hook_video` defaults off; an explicitly enabled channel
policy remains a constraint. Generated-video caps and budgets are ceilings, not quotas.
No cut is paid video merely because it opens the episode. Every generated-video choice needs
essential continuous motion and an explanation of why a still or controlled HTML action is
insufficient. Existing recordings and the shared outro retain their source.

`check-scenes.js --draft` warns about missing or contradictory choices before assets; full checks
also compare the choice with the production handoff. The approval page displays the mode and reason.
Camera HTML is still-camera motion and never counts as true subject motion. Keep the episode
budget, generation cap and no-marks-over-video rule; the static-ground limit is guidance.

## Visual direction and charts (user directive, 2026-09-06)

Read `skills/storyboard/references/visual-direction.md` before planning cuts. Do not copy
one generic render reason across the episode. Text-led quotations and verdicts use the
limited `editorial_html` route; they cannot become the whole episode by declaring motion.
Choose photographs, acted 3D processes, object mechanisms and charts from the story's needs.
Data graphs follow `skills/storyboard/references/chart-design.md` and the shared SVG renderer.
No unsupported route, substituted number card or separate PRELUDE may reach assembly.
The builder reruns source-plan checks and records its version and input hashes before encoding.

## 3D previz for generated cuts (user directive 2026-09-11; optional since 2026-10-18)

**User directive 2026-12-27**. Every new episode requires Blender staging PNGs and contact sheets (`clips:"none"`) for every shot before `shot_image`, and every staged shot image requires both its current Blender composition PNG (Image 1) and its real background panel (Image 2, required for every filmed zone on `wholeSetVersion: 1` when the model takes more than one input).
Local Blender previz movies (`clips:"all"` or `"moves"`, and any subtitled copy) are **optional and generated only when the user explicitly requests them**. When requested on a shot-video v2 board, render shots concurrently per shot in separate sessions (`shotId`, `clips:"all"`, `skipHtml:true`), preserving verified staging stills so approved shot images stay valid; optionally assemble one joined/subtitled reel afterward reusing cached clips with zero Blender re-renders. When a subtitled review copy is requested, subtitles sit in a band under the picture with the shot number and speaker; the film is a local review copy, so the rule against type over delivered video still holds. Never send a preview movie to a video model.
Use the composition PNG and real place panel for image generation and the reviewed finished image for I2V.
A saved renderer, an earlier preview or a supported motion input grants no permission
to attach a preview to a generation request. Episode video
runs through `video_catalog → video_plan → video_approve → video_execute`; a direct adapter call on a configured
episode needs `videoContext`. Contract: `skills/storyboard/references/blender-previz.md` §6 and
`production-mode.md`.
