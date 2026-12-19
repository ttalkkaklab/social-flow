# social-flow

Turn a story into a storyboard, a finished video, and a post you approve. social-flow is a Claude Code plugin built by Zeans at [Ttalkkak Lab](https://github.com/ttalkkaklab).

[<img src="https://i.ytimg.com/vi/cO9SNY7vQRs/mqdefault.jpg" width="320" height="180" alt="Watch Mochi &amp; Bơ, episode 12 on YouTube">](https://www.youtube.com/shorts/cO9SNY7vQRs)

[Watch Mochi & Bơ, episode 12](https://www.youtube.com/shorts/cO9SNY7vQRs) · A Vietnamese-language short made with social-flow. At a café across from the exam hall, Mochi is about to introduce her sister when Bơ asks to break up.

## Quickstart

With Claude Code and Node.js 20 or newer installed, run these in your terminal:

```sh
claude plugin marketplace add ttalkkaklab/social-flow
claude plugin install social-flow@social-flow
claude
```

In the new session, try `/social-flow:platform-guide What frame size should I use for YouTube Shorts?` This reads the bundled guide. To make an episode, start with `/social-flow:project-init` in your project directory.

The plugin has 39 skills. Four commands correspond to the episode review tabs.

| Tab | Command | Scope | Public tools |
| --- | --- | --- | --- |
| 스토리 | [`/story`](skills/story/SKILL.md) | Writer plans lack, goal, obstacle, choice and change before drafting the synopsis, then expands the selection into a detailed story. | `story_read`, `story_write` |
| 스토리보드 | [`/storyboard`](skills/storyboard/SKILL.md) | Director turns the detailed story into scenes and shots. | `storyboard_sequence`, `storyboard_scene`, `storyboard_shot`, `storyboard_read`, `storyboard_apply`, `storyboard_check` |
| 프롬프트 | [`/prompt`](skills/prompt/SKILL.md) | The implementer writes image and video prompts per shot. Older boards keep their shared scene or part prompts. | `scene_camera_review`, `prompt_read`, `prompt_write` |
| 용어사전 | [`/glossary`](skills/glossary/SKILL.md) | Read-only lookup of terms and visual styles. | `glossary_read` |

Before drafting a scene’s image or video prompts, use `scene_camera_review` to prepare its camera plan for a fresh reviewer and record the reviewed revision. Correct unresolved findings and obtain a fresh review after direction changes. See the [scene camera review procedure](skills/review-camera/SKILL.md#before-authoring-prompts).

[Character knowledge](skills/storyboard/references/story-knowledge.md) follows a deciding character’s evidence from synopsis through performed dialogue and shots. A fresh reader checks what each participant could know before the next choice. The story and storyboard tools report missing transfers, inaccessible cues and conflicting accounts in `knowledge`.

For fast serials, [story pacing](skills/storyboard/references/story-pacing.md) tracks three overlapping waits from the script to a measured cut. The writer sees estimates and subtext in the Story tab. A fresh reader checks the turns against performed evidence. Use `scenario_check` with `pacingTiming` for measured playback.

New multi-cycle episodes connect each local answer to the next choice in `pacing.links`. A fresh reader checks those causes. The measured edit can include `pacingTiming.views` to find rapid changes of view hidden inside a storyboard shot.

[Series character memory](skills/_shared/character-memory.md) supports historical reads, draft overlays and reviewed publication with `character_memory_read`, `character_memory_preview`, `character_memory_stage` and `character_memory_accept`.

Each authored synopsis presents five evidence-backed stages, the ordered beat sheet and the [episode question](skills/story/synopsis-handoff.md#track-the-episode-question). Check the setup, payoff, response and optional serial cliffhanger in `story_read.promiseCoverage` and `storyboard_read.scenarioContinuity.promiseCoverage`. The offline Story tab links the cited shot actions and speech. A linked passage still needs the independent reader's interpretation. The [synopsis handoff](skills/story/synopsis-handoff.md) binds the selected turns to performed scenario events and storyboard shots.

The installed story smoke check exercises the configured Codex server and a guarded dry-run edit. Run `node server/test/installed-story-smoke.mjs INSTALLED_PLUGIN [EPISODE]` from a development checkout with server dependencies. Detailed stories use keyed dialogue in prose and receive an independent read of the evidence behind pivotal choices before handoff.

An explicit `/storyboard` still accepts prose-only and combined story-to-board requests. Existing callers can keep using the board tool aliases `story_sequence`, `story_scene` and `story_shot`.

**Want to contribute?** [Pick a good first issue](https://github.com/ttalkkaklab/social-flow/contribute) or [reproduce a provider timeout locally](https://ttalkkaklab.github.io/social-flow/guides/image-request-recovery/). The timeout example runs with zero provider keys.

[User manual](docs/README.md) · [Browser edition](https://ttalkkaklab.github.io/social-flow/) · [Other install options](#install) · [Contributing](CONTRIBUTING.md) · [Apache 2.0](LICENSE) · [CI](https://github.com/ttalkkaklab/social-flow/actions/workflows/check.yml)

## How production works

<details>
<summary>Production order, shot direction and model settings</summary>

Production follows this order: **project setup → characters (text + images) → story →
each shot's characters and lines → icon attributes → Blender storyboard animatic → props and backgrounds (text + images)
→ each shot's start (and end) image → video prompt → each shot's video after the user's
approval**. Each directed scene needs a current Blender animatic before shot images. See [the production order](skills/_shared/production-workflow.md).


[Content-led opening views](skills/storyboard/references/shot-view.md) connect the story's
visible evidence to `shot_icons view`, the Blender camera and the image/video prompt. Explicit
profiles and three-quarter views retain their bearing; body inserts target their staged
detail instead of a face-height default. Inspect generated pixels before accepting a shot.

Image revisions can use `shot_image editExisting:true` with a change-only `prompt` and
optional `preserve` details. The current frame supplies the image and dimensions; each
edit saves a new version and a revised start invalidates its old end. Normal generation
preserves actor layout and gaze alongside the authored camera view, without adding
uniform lighting. Character attributes retain their original language and clothing
clauses; overlong panel prompts report the transport limit instead of dropping style.

Host `shot_image` requests keep the active frames while generation is pending. Save and
inspect the returned output, then call `shot_image` with `action:"complete"`, its
`requestId`, and the same `path`, `id` and `frame`. Completion verifies usable image bytes
and unchanged request inputs before adoption; it does not generate again. Input freshness,
file availability and visual review are separate evidence. Location references preserve
directional geography while the authored crop decides which landmarks fit in the frame.

[Episode first comments](skills/_shared/first-comment.md) introduce the characters and
their relationship, then tease the opening incident without its payoff. Produce prepares
platform-specific copy; publish sends authorized comments from the channel account,
verifies the posted author/text and records receipts so an interrupted run does not
duplicate them. Existing posts can receive the same treatment without uploading again.

[Character depth](skills/storyboard/references/character-depth.md) connects shared identities
to episode choices, personal costs and relationship-specific behavior. Channel, storyboard
and autoproduce use the same guidance; blind review checks the performed evidence before
reading author intentions. Existing schemas remain unchanged, and narrators or incidental
roles do not acquire compulsory subplots or character arcs.

[Story interest](skills/storyboard/references/story-interest.md) is the guidance for whether a
viewer wants the next scene: the question each stretch holds open, the order of telling, who
knows more, pressure that changes and how scenes and serial episodes end. It reuses
`sequence.question`/`payoff` and `scene.turn`/`charge`/`out`, adds no gate, and grades each
claim by its evidence ([survey](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-11-story-engagement-craft/index.html)).
The reviewer's interest rubric is an on-request read. The
[episode anticipation pass](skills/storyboard/references/episode-anticipation.md) runs during
every new or substantially revised synopsis and storyboard: concrete promise, evolving
expectations, earned payoff and performed response. It changes the writing process without
adding a score gate or forcing a twist. Standalone stories resolve within their episode.
For channels choosing a provocative opening followed by a rewind, that pass carries the
opening event and recipient reaction into enacted earlier context, a clear time jump and
one catch-up. It preserves held motives, user-scoped time labels and the eventual payoff.
[Opening by format](skills/storyboard/references/opening-by-format.md) then places the promise
for the board's format and enabled platforms: one short-form opening built for the earliest
window (Reels, 3 s), or on long-form the title and thumbnail first and a first 30 s that
confirms and widens them. `storyboard_sequence` records it as `STORY.opening`, and every story-first
board write prints a reading of it without refusing anything
([research](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-18-opening-hooks/index.html)).
New synopses select one of [18 primary opening hooks](skills/storyboard/references/opening-hook-types.json) per candidate. The chosen scenario supplies `STORY.primaryHookType` to the board. For a direct board, choose it on the first sequence write. The host reviews the audience's first three seconds after the synopsis and again after the text storyboard. Three independent readers see the opening before learning its intended hook. An editorial risk score above 40 points triggers an edit by default. A comparable observation of the same revision uses its channel's ceiling in percent. The two stages share five revision rounds. The handoff reports the best reviewed opening and any unresolved reason to swipe.

For both formats, set the episode's ordered `hookFactors` on a synopsis or first sequence, or save a project default in `production.hookFactors`. Eight [creative factors](skills/storyboard/references/hook-factor-authoring.md) have distinct instructions for synopsis prose and observable shots. Read them before drafting with `project_manage {action:"options"}`. The [global evidence ledger](docs/research/2026-12-01-global-hook-factors/README.md) identifies the source and metric behind each practice area.


[Story intensity](skills/story-intensity/SKILL.md) uses ten researched kinds of pressure
to plan how choices become harder. [Story catharsis](skills/story-catharsis/SKILL.md) uses
fifteen ways to pay off a specific frustration. Storyboard applies both while writing
story-led synopses and boards. Show the pressure, choice and consequence in the actual scenes.
See the [130 pressure cases](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-20-story-intensity/README.md) and
[111 payoff cases](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-20-story-catharsis/README.md).

[Cliché use](skills/storyboard/references/cliche-use.md) makes researched clichés story material.
A drama, comedy or romance episode names what its story is missing, takes a few candidates for
that need from `skills/storyboard/references/cliches.js pick`, moves one property of the one it
keeps and records the choice with `story_cliche`; every other type gets a recommendation and
applies only what the user picks. The review page shows the record above the shots and on each
scene, and none of it scores or blocks
([research](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-18-kdrama-cliches/index.html)).
For an episode that makes a claim (explainer, tutorial, review, advertisement) the same pass
asks for one result promised in the viewer's words and said aloud, proof the viewer can check
on screen and an ending where someone uses it. `sequence.question`/`payoff` hold the doubt and
the proof scene, and once the shots before it have lengths every board write prints when the
first spoken line starts
([study and limits](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-18-promise-and-proof/README.md)).

[Material research](skills/storyboard/references/story-material-research.md) now precedes
new story selection: read existing case collections, verify consequential decisions and
counterexamples, then choose material under the channel's continuity contract. Anthologies
assign fresh roles after choosing material; serials preserve their established cast and world.
Storyboard handles synopsis-only
requests as prose and carries costly choices, secrets and their consequences into scenarios
and shots. Research inspiration stays distinct from documented history; search volume is
not a quality score. SerpApi setup verifies the MCP process with an actual fresh search.

Every new or revised synopsis goes through a [reality check](skills/storyboard/references/synopsis-reality-check.md)
before delivery or scene development. Storyboard and autoproduce verify the plot's material
facts for its place and period, revise the prose, and record the sources and unresolved
assumptions. A synopsis whose central event still depends on an unverified claim stays provisional.

[Prop research](skills/storyboard/references/prop-research.md) precedes every prop's
description and picture: the author looks up the real document or object, saves and views
pictures of actual examples, records `research` on the prop sheet and draws the prop from
them. Board writes, `shot_image` and the review page report a prop drawn from imagination.

The [filmmaking reference](skills/storyboard/references/film-techniques.md) describes camera direction, framing and shot timing. `storyboard_read` exposes the shared 45-entry technique catalogue; `shot.techniques` stores stable IDs with shot-specific reasons. The offline storyboard exports the same catalogue, with a distinct pictogram and explanation for every entry. Camera instructions reach the generic, speech-planning and ASTRA prompt paths.

Character video requests now compile [voice continuity](skills/produce/references/voice-continuity.md)
from pinned cast settings. `video_plan` maps Seedance samples to their actual audio
and image indices, repeats authored Google voice descriptions, and records separate
unreviewed identity/dialogue/speaker/lip-sync findings. Saved plans become stale when
speech, voice settings or reference bytes change. Selected audition samples travel
with the character handoff; no automatic listening gate or paid generation is added.

On a version 2 board, keep consecutive attributed turns on one continuous camera run up to 14 seconds. Legacy shot boundaries keep their original speaker rules. Silent listeners may remain visible. The selected video model limits the pinned voices of one render, and `video_plan` reports a scene over it.
[Scene attention](skills/storyboard/references/shot-view.md#plan-attention-across-the-scene)
chooses the visible evidence independently of the voice: faces, consequential details,
discovery POVs or spatial relationships. Addressing someone does not pull that listener
into the crop; off-screen speech can accompany a hand insert without adding a portrait.
Two characters may share the picture while
the listener stays silent. Silent shots and inner thoughts use image2video instead of
MSR; thoughts use pinned character TTS composed to the measured speech/action clock.
See [dialogue coverage](skills/storyboard/references/dialogue-coverage.md).
`shot_prompt` stores the opening state (`start`), action, closing state and sound separately; `video_plan` recompiles current icons and
reports `directionBindings` for prompt, image, adapter and assembly inputs. It compiles to
the adapter's own prompt limit (2,000 characters on the GenAI image and MSR lanes), dropping
design notes, the beats' acting fields and then expressions before the camera move, action or
lines, and reports a hand-written or legacy prompt saved on the board that drops, locks or reverses
the board's move (`camera_move_missing`, `camera_move_contradicted`). Board writes count unchosen moves, and
`shot_icons` names video shots it leaves without one (`camera_move_unset`).

Motion-graphic shots now persist `shot.motionGraphic`: a semantic type, viewer intent,
selection reason, evidence, visual direction and timing intent. The shared
[21-type guide](skills/storyboard/references/motion-graphics.md) distinguishes
comparisons, workflows, UI demonstrations, mechanisms and other situations.
Twelve abstract families have a deterministic local SVG renderer with bundled
role-based fonts and six contextual themes. Physical mechanisms and recorded evidence retain their
asset routes; a catalog type does not imply an automatic renderer. Storyboard
cards show the choice and reason. Prepare a built-in scene with
`node skills/produce/references/prepare-motion-graphic.js BOARD --shot N`.

Storyboards show camera pictograms with visible movement/speed, planned shot lengths
and incoming cut continuity beside each shot. The length comparison links to the
original shot cards in playback order and keeps unknown lengths unknown. Camera
details remain expandable; still effects are labelled separately. These views derive
from existing fields and do not certify generated motion. See
[action direction](skills/storyboard/references/action-direction.md).

[Shot continuity](skills/storyboard/references/shot-continuity.md) connects concrete
opening/closing poses with the preceding accepted clip's selected endpoint. The local
capture helper records the actual source frame and detects stale trims or replacement
clips; the image prompt assembler attaches a current endpoint as a state reference.
Legacy boards expose missing blocking and inferred connections as advice. Assembly
exports paired boundary PNGs beside playback excerpts, without claiming visual approval.
Shot sound intent now routes by model and mode through `prepare-video-sound.js`: native
audio where supported, supplied audio for explicit LTX conditioning, and timed post
effects otherwise. See [model-aware effects](skills/produce/references/video-sound.md).

The bundled `skills/produce/references/prepare-astra-shot.js` prepares each real ASTRA
request from the whole shot, its authored opening and composed speech. It preserves the
resolved performance prompt in its receipt, uses unlabelled camera/action prose for LTX,
checks duration coverage and records the actual image hash;
audio2video still conditions on one opening image, not the preceding clip or an entire board.

Start a reusable video project with `/social-flow:project-init <directory>`.
A storyboard or video request asks for the project directory if the user has not selected
one. Setup records that directory, then the video, music, image and separate speech choices.
Music and speech each accept an explicit “none.” Authoring and production wait until
`project_manage status` returns `ready` for the selected directory.
It saves SNS targets and connection records, video genre, video/BGM/image/speech
models, visual style, video ratio and output format together in
`.social-flow/models.json`. It creates the channel profile, shared asset catalog
and episode directory, preserves existing content, and asks only missing choices.
SNS credentials stay in the external channel token directory; connecting later
is supported. New episodes inherit a complete settings snapshot, so changing a
default does not change work in progress. See [project setup](skills/project-init/SKILL.md).

Before episode candidates, prepare shared identities and export the bundled
**캐릭터 시트 / Character sheets** with `review-library.js`. The storyboard's
**이번 편 출연진 / Episode cast** links back to those sheets. Missing images remain
pending. [Panel diagnostics](skills/channel/references/character-panels.md) distinguish
shared references from scene images and check 2:3 body / 1:1 face canvases and recorded
subject size. Template freshness alone does not certify visual completion.

`project_manage` provides the same initialization, status, revision-checked update
and episode creation over MCP; `skills/_shared/project-settings.js` is its CLI.
Claude Code's read-only SessionStart hook reports missing settings. Other hosts
use the skill's explicit preflight; neither path silently chooses preferences.

At first setup in a working directory, choose the video type and video model. After checking
its credentials, choose a BGM model for music and audience-only drones, risers and stingers,
or save `models.music:{engine:"none"}` to reuse music or leave scenes unscored. After the music
provider check, choose the image model and its credentials. Finally choose whether
separate TTS is needed; if yes, select its model and configure credentials, otherwise
save `models.speech:{engine:"none"}`. Reuse configured keys, including shared provider
keys. Host/local engines need their tools available, not a separate API key. The [type catalog](skills/_shared/video-types.md) covers
drama, comedy, documentary, explainer, tutorial, review, interview, vlog,
advertisement, music video and custom/hybrid, with each choice's speech direction
shown before selection. The choices are saved in `.social-flow/models.json`
and reused for subsequent episodes until you explicitly request a change. Each
episode snapshots its settings in `.work/model-settings.json`, so a later default
change does not alter an episode already in progress. An unavailable model is
reported instead of silently replaced. See [directory model settings](skills/_shared/model-settings.md).

</details>

A **channel** is one content brand you operate: one `data/` directory per channel, with
tone, theme and pinned character voice IDs in `profile.md`, and publish targets, genre, models, visual style, video
ratio and format saved once in `.social-flow/models.json`. Publish targets:
**Threads · Instagram (Reels) · Facebook Pages · YouTube (Shorts and long-form)**.

The generated-video share of new cuts is one of six saved ids — `full_video` (전체 영상, 100%),
`video_80` (80% 이상 영상, 80–<100%), `video_50` (50% 이상 영상, 50–<80%), `video_30` (30% 이상 영상,
30–<50%), `video_lt10` (10% 미만 영상, <10%) and `no_video` (0% 영상) — chosen once at project setup
and reused. It is a planning target and the cost ceiling: the band's upper bound and the budget
are enforced, and fewer generated cuts than the target is reported, never padded. Only an episode
with no saved value asks, with model, resolution, audio setting, first-pass and retry-inclusive
video costs and an explicit budget cap.
The read-only [cost comparison](skills/autoproduce/references/production-cost.js) uses the same
API price table and routing as production, including minimum billed clip lengths. It labels KRW
conversion as an assumption and excludes image, voice, editing and tax costs. The
[choice contract](skills/storyboard/references/production-mode.md) persists approval and detects
changed quotes. Existing recordings and shared outros retain their source.

Full-video image planning ships the [tactile miniature style pack](skills/storyboard/assets/styles/tactile-miniature-v1/STYLE.md):
five generated PNG references, a versioned manifest, and material, lighting, composition and
content-review instructions. The prompt assembler returns actual reference-image arguments
resolved from the installed plugin, so another machine does not need this episode's images.
Use the references for appearance, not unrelated historical props or story content. Authentic
archives keep their original look. Include `skills/storyboard/assets/` when distributing the
whole plugin; the server-only npm package is not the plugin and does not contain these assets.

The [full-video branch](skills/produce/references/full-video.md) renders every new scene as a
clip in the chosen style, with one visible action per cut, a shared world bible, one camera
contract per shot (the four `visual.camera` slots) and separate channel narration; for
cinematic-miniature it targets a spatial explainer of architectural miniatures, environments
and cutaways. It supersedes the hybrid HTML-only explanation rules below for that episode. When production is requested, the image or video planner reads the current shot settings and checks the selected model’s inputs.
Actual playback and frame reviews are tied to source/clip hashes, and the builder checks the
selected files and refuses loops or freeze padding. These checks enforce review, not a
guarantee that a generator matches the reference on its first attempt.

Gaze planning uses one `shot.eyeline` record for the board eye/direction icon, MCP input,
source-image prompt and filming script. New gaze sequences declare it on related cuts;
unrelated cuts can omit it. Scenes using the property enforce required records and linked
shot consistency; older scenes without it warn. See [eyeline contract](skills/storyboard/references/scenes-schema.md#eyeline-shoteyeline-l07).

Depth of field uses one `shot.depth` record for the board two-plane icon, MCP input,
source-image prompt and shooting script. It counts what the viewer must read at once: one
thing → shallow with the sharp plane named, two or more → deep with the planes listed front
to back. A still-camera focus effect is always shallow. See [depth contract](skills/storyboard/references/scenes-schema.md#depth-of-field-shotdepth-l11).

The visual style is saved once in `.social-flow/models.json` (`style.preset`) and reused by every
episode in every production mode; the checker warns about a board without it. Both prompt
assemblers write the preset's treatment into every generated still, and `check-scenes.js` warns
about a still whose prompt lacks it. A style read on a still is evidence (`not_reviewed` when
absent), not an assembly gate. One shot leaves the episode preset through `shot.style`, an
authored exception recorded with its reason. See [visual style](skills/storyboard/references/visual-style.md).

Assembly compiles each storyboard transition into the production timeline.
`storyboard_apply.transitions` changes selected incoming effects without replacing shots.
For scene changes in place or time, prefer `dip` (fade through black); the storyboard
displays the effect, timing and reason below each shot. Moving transitions
use unseen outgoing video frames, with explicit source trims and narration margins. Missing
handles or conflicting card options block the build. The checked master includes boundary
frame verification and short playback excerpts for continuity review; see the
[cinematic editing contract](skills/produce/references/cinematic-edit.md).

Video comes in two formats. The default is 9:16 short-form (1080×1920/30fps), derived
per platform; YouTube long-form uses 16:9 (1920×1080). The format is saved once at project
setup (`production.format`) and copied into a single `window.FORMAT` line in `scenes.js` that
fixes every build constant downstream. Long-form episodes **mix clips you film yourself with
generated scenes** — where the evidence lives on screen you film it, where the point is
a mood or a place the pipeline generates an image, and scenes that need words or
diagrams on screen become **HTML motion slides**, authored and shown as rendered
keyframes before approval. Quantitative relationships use charts with source values,
a shared scale and narrated focus. Explanatory actions use 3D objects or characters.
Production checks the plan and rendered frames before assembly. **Nothing is drawn over video** (user directive 2026-09-05): a
cut that needs an arrow, a figure or a principle is an HTML slide on a lit studio stage,
with a real 3D object when a thing is the subject. The offline mesh lane renders GLB models
and articulated parts at every frame, with 3D illustration or photoreal materials and refined
curved arrows ([object authoring](skills/storyboard/references/mesh-objects.md)), held to the quality of
`skills/storyboard/examples/reference-slide.html`. Generated video is
reserved for essential continuous action, with no subtitles burned into the picture. **Every cut is chosen by purpose** (user directive 2026-09-06):
the director reads the scene first and writes `STRUCTURE.scenes[].render` — a still under a camera
move, a 3D character scene, a 3D object scene, a data graph, or generated video — with the
reason for the choice ([render routing](skills/storyboard/references/render-routing.md)). The
opening goes through the same choice, so no cut is paid video merely because it starts the
episode (`hook_video`, default off). Generated video sits under the channel's `video_budget_usd`
(default $10 an episode) and the project's `episodeBudgetUsd` — ceilings the author carries into
`PRODUCTION.videoAuthorization.maxUsd`, the one value routing enforces ([budget fields](skills/_shared/video-routing.md)).
One still holding one cut at most (`max_static_ground_seconds`, default 8 s) is guidance, and a
one-picture plate on an ordinary beat is a one-sentence card (`html_plate_max`, default 2).
Narration uses the saved speech model (`models.speech`, Gemini or ElevenLabs v4) with explicit
speakers; in the shooting-script flow it is **your own voice on every scene**, so
the shooting script (`script.md`) carries the lines for every shot — filmed shots get
what to show, what to say, and the filename to save it as; the rest are voice-only
recordings.

Visual direction has [episode checks](skills/storyboard/references/visual-direction.md): copied
render reasons are flagged, text-led quote/verdict scenes are limited, and every opening belongs to
the checked timeline. [Data charts](skills/storyboard/references/chart-design.md) use a shared,
seekable SVG renderer for bars, dots, lines, stacked shares, histograms and timelines. Source
values, honest scales and narrated focus beats drive the picture. The production builder
reruns source-plan and slide checks before encoding and records the plugin version and hashes.

Story approval uses an [evidence-backed contract](skills/storyboard/references/story-quality.md):
choose supported content and an earned ending before polishing the hook. CTA is optional.
An ask stays optional; a forwardable thing does not — an ask requests behaviour from the viewer,
while a forwardable thing is one sentence, figure or verdict they can pass on as-is. Asking to be
shared is an ask, not a trigger. On a short that forwardable thing is `shot.share` on the closing
shot; it is optional, and `check-scenes.js` allows a board without it.
Every spoken scene needs a purpose, and a narration review, when one is run, cites actual lines
for meaning, progression, payoff and grounding. `check-story.js --sent` prints what the video
model is told for each shot, for the cold read before delivery. On a board written with the story
tools, which keep no performance record, `--text` reads each shot from its action and lines. `check-story.js` and full `check-scenes.js` report
a missing or stale review as `not_reviewed` / `stale` evidence; they do not block production, and
a numeric score grants nothing. Existing boards keep their contract and review records when
rebuilding, without silently rewriting approved narration.
These checks describe the workflow, not a promised audience retention rate.
A one-person history short declares `STORY.person` and follows
[person-short.md](skills/storyboard/references/person-short.md): the opening names nobody and
carries no year, the body is cause → block → one blow, the close is one scene after the blow,
the picture changes with every sentence, and optional sidecar subtitles remain separate from the picture.
A message is a sentence that stays true with the episode's names gone — *what leads to what*,
present tense, no figure, no name ([scenario-stage.md](skills/storyboard/references/scenario-stage.md)
§The message): `check-research.js` refuses a past-tense, numbered or hero-named Message cell,
and `check-story.js` requires `STORY.thesis` to be that sentence, heard over the closing picture
at or after the payoff — not the reversal again, not a moral, not the picture described.

The video pipeline (safe zones, reveal sync, subtitle contracts) and the SNS publishing
client carry over from an earlier in-house plugin where they were verified in
production, generalized here to per-channel operation.

> **Content language.** Your channel's language is set in its `profile.md` — tone, TTS
> voice and its `lang` code, subtitle languages — and the skills write in whatever that
> says. What the pipeline is *not* yet is fully language-neutral, so here is the honest
> state of it:
>
> - **The copy style check is Korean-only.** `check-style.py` implements Korean rules —
>   translationese, Korean AI stock phrases, Korean sentence endings. Hand it text in
>   another language and it exits **4 (SKIP)**, saying in as many words that the copy is
>   *unchecked*, never that it passed. A person has to read that copy. (It used to return
>   a clean PASS on English, which is why the SKIP verdict exists.)
> - **Korean-market research tools are optional.** Naver search and Korea's open-data
>   portal (data.go.kr) are extra sources; `serp_*` and `WebSearch` cover the rest.
> - **On-device generation has Korean-specific limits**, noted where they apply: local
>   image generation breaks Korean glyphs (text-bearing frames go to the paid path), and
>   the local STT default is tuned for Korean.
> - **The channel browser UI speaks English and Korean.** `serve.js` picks up `?lang=`,
>   then the browser's language, and falls back to English; the header carries a picker.
>   Adding a language is one entry in its `STRINGS` dictionary — the self-test fails if
>   any language is missing a key English defines.
> - **The storyboard review render speaks English and Korean too.** The template picks the
>   language the same way and puts the picker at the end of its section menu; the episode's
>   own copy stays in whatever language `scenes.js` is written in. Two things there don't
>   follow the picker: the check-strip *sentences*, which are hardcoded English (moving them
>   into the dictionary is the unfinished half of that pass), and the heuristics that read a
>   Korean sequence heading to guess a shot's playback beat — an explicit `beat:` overrides
>   those anyway.
> - **Still Korean-only: the shooting script and the research parser.** `make-script.js`
>   writes `script.md` — the page you read while filming — with Korean headings, and
>   `check-research.js` finds a research.md's verification table by Korean heading words.

Storyboards start with complete scenes: a character wants something, an event changes
what is possible, and a visible choice produces a consequence. The author then divides
those scenes into shots. There is no default runtime or shot-count quota; staging,
dialogue and listener reactions determine the length. Actual model clip limits are
production constraints, handled at natural action boundaries. Read
[the storyboard workflow](skills/storyboard/SKILL.md) before authoring a new episode.

Reviewers first read only the actions and dialogue the audience will see and hear.
Private plot explanations cannot repair a missing screen cue. Production planning
carries essential actions, reactions and object states into the video request, including
silent beats and action that overlaps speech. Local diagnostics expose omissions; a
clean schema result does not prove story comprehension or generated video quality.

Independent visual review collections use the installed storyboard planner and production builder:
[animation review workflow](skills/produce/references/animation-review.md). The JSON-driven collection
compares still-camera portraits, contextual 3D character scenes and object mechanisms, and records the
installed entrypoint and asset hashes. These silent previews wait for user feedback and are not
publishable episodes. Improve reusable plugin templates and rebuild; do not hand-edit their outputs.

Background sheets default to separate front and back camera images in
`SB_DOC.locations[].panels.front` and `.back`. `shot_icons.backgroundView` records the
opening camera direction (`front` or `back`) in `visual.camera.backgroundView`, and
`shot_image` selects the matching panel. Front is the establishing view; back looks
across the same space from the opposite side. Existing `imageUrl` sheets remain readable
for the default front view with a missing-view warning; a missing back panel is not substituted.
Built sets use the same direction against their establishing camera and reject an opposing
subject viewpoint before rendering. See [asset sheets](skills/storyboard/references/asset-sheets.md).

Before image generation, store the scene's fixed positions, landmarks and axis in
`storyboard_scene.directionDefaults`. `shot_image` puts that plan in the first shot's prompt
and uses its saved image as a spatial reference for subsequent shots in the same location.
The current shot supplies the next camera view, action and prop state. The same field gives each
picture beat its camera state: a full move or a micro move in `cameraMoves`, a hold with its reason in
`cameraHolds`, and `cameraRest` (`locked` or `unset`) for the rest. A micro dolly's second composition
is cropped from the shot picture.

## Scene video generation

For a new generated storyboard use [continuous shots](skills/storyboard/references/scenes-schema.md#continuous-shots).
The director previews an ordered scene draft with `shot_composition_preview` and saves
one shot per uninterrupted camera run of up to 14 seconds. Keep dialogue and required
acting pictures in that shot. On version 2, gateway MiniMax H3 can render two consecutive
setups in one take. Run `video_group_preview` with the episode and scene number, then repeat
the inputs with `expectedRevision` and `proposalId` in `video_group_apply` to save the pairing.
Use the returned `part` once per pair in `video_plan`. The director keeps both shot IDs and
the editor measures the actual cut. See the [camera group workflow](skills/generate-cut-videos/SKILL.md#paired-camera-setups).
For a single shot, plan its video with `video_plan {episode, sceneNo, part: shotId, requestId}`.

On boards without `shotVideoVersion`, use the older scene plan below.
Author each camera setup as a shot. Plan one request for all shots in a scene with `video_plan {episode, sceneNo, requestId}`. A scene longer than one model call, or with more voices than one call binds, is generated in parts: `storyboard_scene` `parts` names where parts B, C… start, the scene keeps its number, place, time and event, and each part is planned with `part`. A shot-video board (`STORY.shotVideoVersion`, raised with `story_scene {shotVideoVersion: 1, scenes: []}`) has no parts: each shot states its camera work, length, three states, pictures and opening positions, may keep a prompt of its own, and is planned as its own call with `part` set to its shot id. What this section says the scene supplies to one request (its prompt, opening positions, cuts and the incoming transition of a shot) describes a board without that marker. A plan returns `promptTemplate`, the submitted prompt with named references such as `{hero.face}` and `{hero.voice}`; edit it and plan again with `prompt`, and the planner fills in the reference numbers of the request it submits. On the GenAI engine the scene is one `POST /v1/generations` scene-mode request (`astra_genai_scene`) that carries those names: the gateway numbers them and adds no sentence, and `video_plan` checks the numbering, frames and cuts with `POST /v1/generations/validate` before approval ([GenAI common API](skills/_shared/astra-genai.md)). In a scene with a cast or native dialogue the approved lines stay as written and a new sentence must be a supported camera, blocking or media cue ([scene prompt design](docs/research/2026-11-24-video-model-prompting/scene-prompt-design.md)). Each shot carries its incoming transition, frame interval, framing, action and image roles. The scene supplies opening positions, dialogue in playback order and one continuous soundtrack. A blocked plan identifies the exact shots and inputs that the selected adapter cannot transmit. [Scene generation workflow](skills/generate-cut-videos/SKILL.md) · [Adapter capabilities](skills/_shared/video-routing.md)

## Persistent 3D locations

`location_manage` builds versioned 3D sets (in Blender, or in three.js without it), exports GLB, scores the location sheet's panels against the set (`match`), renders multi-view sheets and shot references, binds them to stable shots, and rejects stale references or changed asset bytes. The shared storyboard adds an offline 3D viewer with orbit, top view, wall visibility, object inspection, camera-path scrub and camera proposal export. Spatial image prompts include the location render as a scoped image input; actual review status stays explicit. See [location workflow](skills/storyboard/references/location-assets.md). Shot images frame each shot with the set's three.js composition guide (Chrome); Blender is needed for per-shot reference renders and previz clips, and a local HTTP server for the viewer. Existing boards are unaffected until a shot binds a location; no paid generation is implicit.

Plan shared space before storyboard images: location bindings now carry actor start/end
positions, body facing, gaze targets and set endpoint states. The `previz` action renders
that same set/camera/blocking into both source references and a motion clip. Continuity
diagnostics warn about position, direction, gaze, custody and action-axis changes across
related cuts; intentional time skips carry a reason. Cast sheets supply appearance while
the shared location controls composition. Actual generated images still need inspection.

For a moving storyboard before AI images, register reusable character rigs and prop
grips with `location_manage sheet_asset`, bind their sheet versions and camera marks,
then run `animatic`. Each scene or part gets a contact sheet with a row per shot (opening, middle
and closing frame), and a shot whose camera moves gets a clip. The storyboard page shows them
beside the scene's video.
The result includes wrist reach, prop contact distances and sampled visibility.
See [direct a Blender animatic](skills/storyboard/references/sheet-staging.md).

## Requirements

- Node 20+, ffmpeg, Google Chrome (headless capture), python3
- `uv tool install --python 3.12 "mlx-qwen3-asr[aligner]"` — for `stt_local_transcribe`
  and ingest's Korean STT. The first call downloads ~3.4GB of Qwen3-ASR-1.7B weights
  into `~/.cache/huggingface`. Installed elsewhere, point `QWEN3_ASR_BIN` at it
- Blender 4.2+ (`brew install --cask blender`, or `BLENDER=<executable>`) — for the seven
  `blender_*` previz tools (camera, blocking and body timing as numbers, rendered headless) and for
  `bake-blender.py`'s Cycles object sheets. No add-on, no GUI session, no account. Without it an
  optional previz renders in three.js through headless Chrome (`previz-template.html`)
- whisper.cpp (`brew install whisper-cpp`) + `~/.cache/whisper-cpp/ggml-large-v3-turbo.bin`
  — the ingest STT fallback when mlx-qwen3-asr is missing. Recording mode needs
  **Screen Recording and Microphone** permission for your terminal app
  (System Settings → Privacy & Security)
- API keys and platform credentials — see the next section for what each one unlocks

> **Load-path caveat**: a marketplace install prefixes the server's tools per plugin, so
> the live names read `mcp__plugin_social-flow_social-flow__*` (measured on Claude Code
> 2.1.251); a project `.mcp.json` or Codex names them `mcp__social-flow__*`. Every tool
> stays callable under either name, but pre-approval is a permission rule, and Claude Code
> matches a plugin server only in the plugin form — so each skill's `allowed-tools` lists
> both spellings. Check the real names with `/mcp` when you call a tool by hand. `data/` is
> created relative to the **session cwd**, not the plugin root.

## API keys — what each one unlocks

The keys come in two independent groups, and **you can stop after either one**.

**Group 1 — production keys.** These make the video. `OPENAI_API_KEY` unlocks GPT Image, the
usual saved choice for the cover and any frame with text on it (local image generation garbles
Korean glyphs); the saved image model in `.social-flow/models.json` decides which engine makes
each still, not a per-frame heuristic. `GEMINI_API_KEY` enables [Nano Banana images and Omni 1.2 video](docs/research/2026-12-13-gemini-media/),
Gemini TTS and Lyria. On-device `image_local_generate` is a $0 image choice,
and speech uses the saved Gemini model or ElevenLabs v4 with its own API key.
Raw speech needs no automatic paid review; record generation provenance and
`not_reviewed`. Only explicitly requested reviews add reviewer cost.
For research, `SERPAPI_API_KEY` and the Naver pair are
optional too; the storyboard skill falls back to WebSearch.

**Group 2 — platform credentials (Threads · Instagram · YouTube · Facebook). Entirely
optional, and they're what turns the tool from a video maker into an operator.**

- **Set them up** and the pipeline runs end to end and keeps running on its own:
  `publish` posts directly to your accounts, and the growth skills (`grow-threads`,
  `grow-youtube`, `grow-instagram`) take over day-to-day operation on `/loop` —
  replying to comments, watching insights, joining keyword conversations, refilling
  the publish queue, and posting inside the standing authorization you approved once
  at `init`. A just-published YouTube video also gets a velocity watch: the tick samples
  its live view counter every `velocity_watch_minutes` (default 30), and a video running
  ahead of the channel's own recent episodes at the same age goes into a channel-shared
  handoff that the Threads loop can spend one push post on. Insight tools
  (`threads_insights`, `youtube_insights`, `instagram_insights`, `content_feedback`)
  start reporting real numbers, and `review-recent` can score your last five
  episodes against your own medians.
- **Skip them** and everything up to and including production still works. Research,
  storyboard, image generation, narration, the build — `produce` writes the finished
  9:16 or 16:9 video plus per-platform text into
  `data/<channel>/episodes/<topic>/output/`, and you upload those files by hand. Only
  the publishing and growth-loop half is unavailable: the 11 publish/review/insight tools
  aren't listed without credentials, and the growth skills have
  nothing to drive. Explicit tool-disable settings can reduce that list further.

Credentials are per platform, so this is not all-or-nothing — a YouTube-only setup
publishes and grows YouTube while Threads and Instagram stay manual. Add a token
later and the matching tools appear without restarting the server. The three
`setup-*` skills walk the account signup and token issuance with a browser, handing
back to you only at the steps that need a human (login, verification codes, consent
screens); `skills/publish/references/token-setup.md` documents the manual route.

Exact variable names, defaults, and file conventions:
[Environment variables & credentials](#environment-variables--credentials).

### What costs money, and what doesn't

Generation is metered by the vendor unless it runs on your own machine. Four
capabilities, four different answers.

**None of it happens before you approve the storyboard.** The storyboard skill plans every
still, slide art and clip — prompt, engine, price — and generates nothing; `produce` makes the
calls after approval. So a plan you send back or drop costs $0, and the approval screen shows
the whole projection rather than a bill that has already partly arrived.

| Capability | Free / on-device | Paid | Costs money unless… |
|---|---|---|---|
| **Images** | `image_local_generate` — Z-Image Turbo via mflux, $0. Optional: `ideogram_local_*` (Ideogram 4.6 Dev open weights on this Mac) and `mlx_image_*` when MLX Core is running. Initial image setup recommends ASTRA GenAI (`astra-genai` / `z-image-turbo`); local mflux is an explicit alternative | `gpt_image_*` — OpenAI, per image by quality | …you accept no text in the frame. Local generation breaks Korean glyphs apart, so covers and any text-bearing frame need GPT Image or a host tool. The saved image model in `.social-flow/models.json` decides; nothing reroutes a frame on its own |
| **Video** | deterministic HTML motion slides rendered locally with headless Chrome. Optional: `ltx_video_generate` (24fps, RAM-capped). Under Grok the CLI's own `image_to_video` is the setup-time recommendation (1–15 s, 720p ceiling, subscription allowance) | Seedance 2.x (ModelArk) per second · ASTRA GenAI (LTX) | …you use the HTML motion lane or the Grok host lane. The saved video model decides the paid engine. A channel can prohibit stills and still spend zero on generated video; Ken Burns does not count as true motion. mlx_video is not the default and is not on the Seedance face-policy table |
| **Speech (TTS)** | Your own recording or local VoxCPM2 | Gemini TTS, gateway speech or ElevenLabs `eleven_v4` | Generate with the saved voice and record provenance. Local VoxCPM2 runs on Apple Silicon. |
| **Transcription (STT)** | `stt_local_transcribe` — Qwen3-ASR via mlx, $0 (whisper.cpp fallback) | none | never — there is no paid STT path here |
| **Music (BGM)** | Connected ACE Music or a reused channel bed | Recorded historical take | …you reuse audio or choose an installed local pack |

A near-zero run is possible: local images, local transcription, no generated video, no
BGM. Local VoxCPM2 can synthesize the dialogue. Each take records the selected model and review status. What you give up is a proper cover frame (it
needs rendered text) and background music.

A realistic paid episode is small. The default economy tier spends about
**$0.27–0.29** — one high-quality cover image plus one 30-second BGM clip, with
everything else local — against the growth plan's per-episode cap
(`max_cost_per_video`, template default $1.00), one of the spending ceilings beside the
project's `episodeBudgetUsd`, enforced before spending, not after. Generated video is the
expensive step: a silent Seedance hook clip takes the episode to about $0.81 on the 2.0 mini
grade (about $3.00 on 2.0 at 1080p), which is why generated cuts stay off unless the cut needs true motion and the cap allows it. The
engine is the saved video model in `.social-flow/models.json`, not a per-cut escalation; an
unattended loop with no saved settings reports `project_setup_required` instead of guessing.

Prices live in one file, `skills/autoproduce/references/prices.tsv`, each row
carrying its evidence grade and source. `cost-report.sh` reads only that file and
**fails rather than guessing** — an unknown price exits 1 (verdict unavailable),
never 0.

Full detail — per-capability setup for both lanes, every key's signup and billing
steps, the on-device installs, worked cost arithmetic, and how the caps work:
**[Configuration and costs](docs/configuration.md)**.

## Install

The quickest path is the marketplace — two commands, nothing to build:

```bash
claude plugin marketplace add ttalkkaklab/social-flow
claude plugin install social-flow@social-flow
```

The MCP server ships as a self-contained bundle, so the plugin works right after
install — no `npm install` step. To hack on the plugin itself, clone instead:

```bash
git clone https://github.com/ttalkkaklab/social-flow.git
cd social-flow/server && npm install && npm run build
```

`server/dist` is committed, so a fresh clone works without building — you only build
after editing `server/src`. `npm run check` runs the build plus the tool contract
tests (`server/test/`) — no external API calls, just the tool surface: schema
validity, definition ↔ handler routing, behavior hints consistent with descriptions,
enums matching their source-of-truth constants, generated-file path safety. If you
change `server/src`, make `npm run check` pass and commit `server/dist` with it.

Load the plugin by pointing at your clone:

```bash
claude --plugin-dir /path/to/social-flow
```

### Claude desktop app — Cowork and the chat

Cowork loads this same layout — the skills, the bundled agents and the local MCP server all
load when the session runs on your computer (Anthropic's
[platform-support table](https://claude.com/docs/plugins/platform-support)). In the desktop
app open **Customize → Plugins**, select **Add marketplace** and enter the GitHub shorthand
`ttalkkaklab/social-flow`, then install `social-flow`; or **Add → Upload plugin** with a zip
of this checkout (200 MB and 5,000 files per plugin). A plugin on the account also reaches
claude.ai chat and Claude Code as a synced plugin. The desktop app starts the server with no
shell, so the keys come from `~/.config/social-flow/.env` (§ Environment variables) —
`userConfig` would not do, since Cowork ignores a server that references an option without a
default and never prompts. The layout settles the install; whether Cowork's sandbox carries
ffmpeg and headless Chrome for the produce skill is unmeasured.

The chat surface ignores a plugin's local MCP server, so the plain chat takes the tools
through a desktop extension instead — MCP tools only, no skills:

```bash
npx -y @anthropic-ai/mcpb pack . social-flow.mcpb   # manifest.json + .mcpbignore choose the contents
```

Double-click `social-flow.mcpb`, or **Settings → Extensions → Advanced settings → Install
Extension…**. The install dialog asks for the three production keys,
the SerpApi key and the credentials directory (`manifest.json` `user_config`); every other
variable comes from the `.env` file in that directory. The bundle validates and packs here;
installing it is unmeasured.

### ChatGPT desktop app, Codex CLI, Grok CLI, and Buzz

The plugin layout is Claude-compatible across CLIs, so the same repo installs there too:

```bash
# Grok CLI — skills, agents, and the MCP tools all connect (measured on grok 1.0.5)
grok plugin install https://github.com/ttalkkaklab/social-flow.git --trust

# ChatGPT desktop app and Codex — one plugin directory since 2026-07-09. The portable manifest
# is the root plugin.json + mcp.json (type: stdio) on the agent-plugins.org schema;
# .codex-plugin/plugin.json stays as the compatibility overlay that spec names, carrying the
# same requires_local_executor flag. A local MCP server makes it a desktop-only plugin, so it
# installs in the desktop app's Plugins tab from this marketplace and in Codex — not in
# ChatGPT on the web or mobile. The public directory takes local-MCP plugins from approved
# partners only, so the marketplace is the route. Both files hold to their schemas; how
# codex 0.162 and the desktop app load the pair is unmeasured.
# Codex CLI — the skills load; MCP tools don't wire up yet (measured on codex 0.147.0)
codex plugin marketplace add ttalkkaklab/social-flow
codex plugin add social-flow@social-flow

# Buzz — persona pack at `.plugin/plugin.json` (skills + MCP). Validate, then
# point the nest at this checkout so agents pick up the working tree, not a
# stale marketplace snapshot:
buzz pack validate /path/to/social-flow
mkdir -p ~/.buzz/packs
ln -sfn /path/to/social-flow ~/.buzz/packs/com.ttalkkaklab.social-flow
```

API keys travel the same way as under Claude — shell environment variables where there is
a shell, and `~/.config/social-flow/.env` where there is none (the ChatGPT desktop app, Cowork).

**The saved model choice governs there too.** Codex and Grok ship their own `image_gen` (Grok also `image_edit`), and Grok
ships `image_to_video` and `reference_to_video`. Initial image setup recommends ASTRA GenAI
(`astra-genai` / `z-image-turbo`); readable-text images require GPT Image 2. Video setup
recommends a supported host tool. An explicitly selected host tool is saved as `engine:"host"`
and logged on the subscription allowance with `image.host` / `video.host` ledger lines at $0. A saved
API engine wins over host detection, and a fallback after a failed host call is asked for, never
silent. Claude Code has no such tools, so the engine tables above apply there. The storyboard
records the saved providers in `window.PRODUCTION.imageProvider` and `videoProvider`
(`host` | `astra` | `api`). The Grok video tool tops out at 720p, and the builder scales that onto the 1080p canvas.

Work products accumulate under `data/` relative to the session cwd, so the convenient
setup is to start Claude Code in the directory where you want your content and add
the plugin with the flag above.

## Pipeline

Story and production share a [direction guide](skills/storyboard/references/retention-direction.md).
Each development pays part of the opening promise with evidence or a changed expectation.
The board maps those beats to visible changes, sound events and the final payoff. Production
checks that map against the finished video at delivery speed, including a listen to the mix.
Autoproduce names channel beds as `asset` cues or generates the episode's own cues within its authorized allocation.
New timeline-scored boards use `MUSIC.$timeline`: music enters at a stable shot-ID/offset,
continues across cuts without restarting, and follows one span-relative gain curve until
its authored exit. Assembly resolves actual rendered frame boundaries before mixing.
New Gateway MiniMax H3 takes keep dialogue and environmental sound in the scene. Generate new background score with ACE Music and bind its song ID, file and SHA-256 to the storyboard cue. Existing takes with native score can still be selected and assembled. Compare a separate cue with the dry scene using `build-reel.sh WORK BOARD --music compare --from-shot ID --to-shot ID`.
`$timeline:[]` needs no separate BGM file and retains audio from the take. `story_music` decides each
scene (`native` for a retained historical H3 score, `score` for a separate cue, or `none`) against the channel's saved
`production.musicDirection`, so silence is a recorded choice; a span may start later in its cue
(`sourceStartSeconds`), and the build reports an undecided scene, a cue file with no generation
receipt in the episode and a span resting more than 20 LU under the speech. `story_music` takes
`cues` (`name`, a `prompt` or an `asset`, `reason`) and `spots` (`scenes`, `decision`, `reason`, and
for `score` a `cue` with optional `start`, `end`, `sourceStartSeconds`, `fadeInSeconds`,
`fadeOutSeconds` and `gainDb`); a `none` spot takes only its reason, and `path` alone reports
without writing. The channel's notes live in `production.musicDirection` (up to 20, `project_manage update`). Legacy cue boards keep their
existing defaults. See [timeline scoring](skills/storyboard/references/scenes-schema.md#music-cues-windowmusic-sound).
Shot-relative music gain curves and configurable ducking shape dialogue and reveals; low
speech-to-music separation is a review warning, not an assembly gate.

Every scene on a new story-first board also gets a decision about sound heard only by the
viewer. `storyboard_scene` records `audienceSound` (`use` or `none` with a reason).
A `use` decision can name whose experience the viewer follows (`perspective`), the change
visible on screen (`shift`) and the moment the sound ends (`exit`). The scene card shows
these notes beside the cue preview. For example, a contestant's confident smile can carry
a short pitched cue that ends just before the start call.
`storyboard_read.audienceSpotting` shows which decisions or cues still need attention.
`storyboard_apply.audienceEffects` plans the sound and places it on the accepted cut, so a
drone can start at a glance, carry over a cut and release before a line. Room tone and the
music score have their own tracks. New audience drones, risers and stingers use the connected ACE Music service and play on the audience track. Physical sounds already heard in the video keep their original soundtrack. See [audience cue placement](skills/produce/references/video-sound.md#audience-effects).

An unverified playback check is recorded as `not_reviewed`; it does not hold the episode from
the publish queue. These are editorial checks; completion-rate improvements require audience
measurements.

```
/social-flow:project-init .                # 0. project defaults (once per working directory): SNS targets · genre · models · style · ratio · format → .social-flow/models.json
/social-flow:channel add my-channel        # 1. channel profile (once)
/social-flow:branding my-channel           # 1.2 (optional) profile image — 4 candidates → HITL pick → 95-point convergence
/social-flow:intro my-channel              # 1.3 (optional) channel intro — 4 concepts HITL → 4s render on the saved video model → 90-point convergence (spliced after the episode as a closer)
/social-flow:setup-threads my-channel      # 1.4 (optional) SNS account setup + API tokens — browser HITL, ego lite only (per platform: setup-instagram · setup-youtube)
/social-flow:ingest my-channel record      # 1.5 (optional) screen+voice recording → timeline — an alternative research source
/social-flow:story my-channel "July FX swings"        # synopsis, then detailed story
/social-flow:storyboard my-channel 20260729-fx        # direct the selected story into scenes and shots
/social-flow:prompt my-channel 20260729-fx scene 1    # write the video prompts for the shots in scene 1
/social-flow:glossary "match cut"                     # look up a term
/social-flow:produce my-channel 20260729-fx           # 3. video + per-platform text
/social-flow:publish my-channel 20260729-fx           # 4. [approval] → publish → record permalinks
/social-flow:grow-threads my-channel init             # 5. (optional) Threads growth plan [approval — standing authorization]
/loop 30m /social-flow:grow-threads my-channel        #    then an autonomous growth tick every 30m (inbox replies · insights · keyword conversations · judgment-based posting · one push post for a handed-over breakout — reviews recorded as evidence)
/social-flow:grow-youtube my-channel init             # 5-b. (optional) YouTube growth plan [approval — standing authorization]
/loop 1h /social-flow:grow-youtube my-channel         #     then a tick every hour at rest (comment replies · metrics · queue refill authoring · queue publishing · velocity watch → breakout handoff), 15–30m while a watch is open
/social-flow:grow-instagram my-channel init           # 5-c. (optional) Instagram growth plan [approval — standing authorization]
/loop 1h /social-flow:grow-instagram my-channel       #     then an hourly tick (comment replies · skip-rate watch · queue refill authoring · queue publishing)
/social-flow:topic-scout my-channel                   # 1.6 topics the market has already validated — md source of truth + chart HTML
/social-flow:review-recent my-channel                 # 6. feedback HTML for the last 5 episodes (funnel · bars · next-episode levers)
```

Each episode authoring assignment runs in a fresh host subagent. A writer saves the short synopsis and detailed story, a director turns the checked story into a shot board, and an implementer writes prompts from that board. Claude Code loads the three profiles from the plugin's `agents/` directory. On Codex the coordinator gives each new child the corresponding profile path and disables conversation forking. The coordinator resumes at the requested stage using the saved revisions and reports any host that cannot provide a fresh context. [Episode authoring handoffs](skills/_shared/production-workflow.md#episode-authoring-handoffs)

Show the scenario before detailed authoring without adding an approval pause unless requested.
Prepare [character, prop and background/location sheets](skills/storyboard/references/asset-sheets.md)
before shot design and export the shared review template with its `--check` result.

Each step checks the previous step's output — produce stops on an unapproved
storyboard, publish stops on unfinished production, and each points you back to the
step that's missing.

Steps 1 through 3 need no platform credentials. Steps 4 onward — publishing, the
growth loops, and `review-recent` — are the half that platform tokens unlock; without
them the pipeline ends at `produce` with the finished video and per-platform text in
`output/`, ready to upload by hand.

**One topic string straight to a finished video** (steps 2–3 with no human approval):

```
/social-flow:autoproduce my-channel "July FX swings"   # scenario → asset sheets → shared storyboard → authorized production → output
```

Without a human, the run keeps the operational contracts — fact verification (3+
cross-verified claims), the contract checkers, the build report (drift 0) and the cost cap —
and records everything else as evidence: the batched scenario read (curiosity · fear · intrigue ·
comedy), narration reads, the copy style checker's findings and a content-reviewer read are
advice, `not_reviewed` when skipped, never a reason to hold a finished episode. The **economy
tier is the default**: still backgrounds with Ken Burns and HTML motion slides, roughly
$0.27–0.29 per episode (a silent Seedance hook clip, only where the routing or an explicit
`hook_video` picks video, takes it to about $0.81 on 2.0 mini 720p; plan cap default $1.00).
Generated cuts use the saved video model in `.social-flow/models.json`; no metric promotes a
b-roll to another engine. Authoring is capped at **2 episodes
per platform loop per day** (hard cap, counting successes and failures), and
`check-duplicate.py` compares every candidate topic against the channel's whole back
catalog to throw out rewordings of things already made. Unit prices (and the legacy
model ladder) live in `skills/autoproduce/references/`. This is also the skill the
growth loops call when they refill their own queues.

**Threads copy is written for one of two outcomes.** Reach and replies come from
different posts, measured on 61 popular posts by other people plus Meta's ranking card
and two third-party datasets (2026-09-19). The playbook now picks the intent before the
draft, carries the measured type table (a verdict request takes a median 59 replies where
an information post takes 13), drops "1–3 lines" for "is it read to the last line", and
adds the hook-plus-own-replies chain — one short post with the substance in self-replies,
which `threads_publish`'s `replyToId` already supports. The growth loop reviews a chain as
one draft and replies to its own post after publishing. See
[the research](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-09-19-threads-post-styles/README.md).

**Style check** — wherever Korean text is produced (storyboard authoring, produce
right before TTS and per-platform copy, publish right before approval,
content-reviewer verification), `check-style.py` deterministically flags AI-sounding
prose. It catches translationese, stock phrases, assistant-register endings,
comma-after-connective habits and context-dependent vocabulary suggestions, tiered S1/S2/S3; an S1
finding is a suggestion (exit 2 is a signal, not a block). Each of the 8 surfaces (narration, subtitles, card text, four platform
copies, comments) has its own thresholds and disabled rules — the check doesn't fight
the register the playbook itself demands, like Threads banmal or Facebook's
case-collecting closers. For video surfaces, `platform-guide/references/extract-text.js` pulls the text out of
scenes.js.

**Write for the channel's actual audience and voice.** Use natural, precise Korean;
there is no universal school-grade vocabulary limit. Preserve familiar adult expressions
and explain necessary terms only when the audience needs the context. E1~E3 matches
are S3 review suggestions with no score deduction or blocking verdict. A match alone is
never a reviewer P0. Other S1 defects are suggestions too; they are reported, not enforced. The rule source is
`skills/platform-guide/references/korean-style.md` §Eye level.

**Storyboard adversarial reviews** — the checker catches what rules can catch; the
layer above it is what a person has to read to feel. Overused antithesis, triple
lists, sermon-style closers, a rhythm where every sentence reads at the same length.
So the storyboard skill can call the adversarial reviewer `storyboard-reviewer` on the
narration alone, on request or for a concrete uncertainty, before any shot has a camera — the
spoken sentences, numbered and handed to the reviewer inline so it opens no file:

| Review | What it reads | Score is |
|---|---|---|
| Narration mode (legacy-authoring §4.4) | the narration alone, without the picture — does the topic and the content come through | total; a requested improvement loop targets 95, cap 3 reads |
| Vocabulary mode (legacy-authoring §4.5) | the same sentences — are the words what a person says | **lowest sentence**; the same loop on request |

Those are the only reviewer calls in the flow (0.50.0). The six board reads, the plan
review and the slide loop of 0.49 came out after measuring 358 reviewer runs: a call cost
2–8 million input tokens and 8–14 minutes, an episode ran twenty to sixty of them, and on a
full session the reviewers used more tokens than the session itself. What they looked at is
now `check-scenes.js`, `check-slide.js`, `check-style.py` and the author's own read of the
board, the images and the slide key frames — with anything left over going onto the human
review screen. Only the story order and the episode cast refuse a write, and each shot's video
waits for the user's yes (`video_approve`). The other modes (copy · scene · camera ·
sound · image), `slide-reviewer` and `content-reviewer` plan mode still exist for a read the
user asks for by name. autoproduce has no human to decide, so there a read still short after
the third pass is recorded as evidence and authoring continues with the best justified draft.

**Storyboard-first shooting flow** (for polished demos and tutorials — the order flips):

```
/social-flow:storyboard my-channel <topic> as a shooting script   # scene design + shooting script (script.md) → [approval]
/social-flow:ingest my-channel record <topic>                     # film against the script → transcription + scene alignment (alignment.json)
/social-flow:produce my-channel <topic>                           # cut the recording into a 9:16 edit (your voice + real screens, no TTS)
/social-flow:publish my-channel <topic>                           # [approval] → publish
```

## Repository layout

```
social-flow/
├── .claude-plugin/plugin.json   # Claude Code plugin manifest
├── .grok-plugin/plugin.json     # Grok CLI plugin manifest
├── .codex-plugin/plugin.json    # Codex CLI plugin manifest
├── .plugin/plugin.json          # Buzz persona pack (Open Plugin Spec)
├── personas/                    # Buzz pack persona (pipeline.persona.md)
├── plugin.json                  # ChatGPT desktop app · Codex portable manifest (agent-plugins.org)
├── mcp.json                     #   its stdio server entry
├── manifest.json                # Claude Desktop extension (.mcpb) manifest — .mcpbignore picks the contents
├── .mcp.json                    # internal MCP server registration (social-flow)
├── server/                      # internal MCP server (TypeScript, stdio) — 220 tools
│   └── src/
│       ├── index.ts             # entry (publish/insights tools exposed per credential file)
│       ├── tools.ts             # tool definitions — 220 tools, including voice auditions and opt-in acting review
│       ├── handlers.ts          # zod validation + routing
│       ├── sns-client.ts        # Threads·IG·FB·YouTube publish/comments
│       ├── serp-client.ts       # SerpApi (key masking + response slimming)
│       ├── naver-client.ts      # Naver Open API (news·blog·web·cafe…)
│       ├── datago-client.ts     # data.go.kr (search·detail·download·odcloud·standard open API)
│       ├── image-client.ts      # OpenAI GPT Image generation
│       ├── zimage-client.ts     # Z-Image Turbo on-device generation (mflux/MLX)
│       ├── ideogram-local.ts    # Ideogram 4.6 Dev on-device generation and editing (mflux MLX port, Python worker)
│       ├── mlx-serve-client.ts  # MLX Core / mlx-serve HTTP client (image·edit·music·video·3d)
│       ├── qwen3-asr-client.ts  # Qwen3-ASR on-device STT (mlx-qwen3-asr CLI)
│       ├── seedance-client.ts   # Seedance 2.x — t2v·i2v·reference (BytePlus ModelArk)
│       ├── tts-client.ts        # Gemini TTS — single speaker + 2-speaker dialogue
│       ├── elevenlabs-client.ts # ElevenLabs TTS — single voice · multi-voice dialogue · voice list (REST)
│       ├── music-client.ts      # Lyria — 30s clips (batch) + variable length (streaming)
│       └── media-utils.ts       # path validation · base64 saves · PCM→WAV utils
├── skills/
│   ├── project-init/            # workspace defaults, SNS records and repeatable episode setup
│   ├── channel/                 # /social-flow:channel — channel & profile management
│   │   └── references/          #   resolve-asset.py (catalog lookup) · serve.js (channel browser over HTTP — pick a channel, then storyboards or characters; serves data/ so storyboard.html opens in place)
│   ├── branding/                # /social-flow:branding — channel profile image (4 candidates → HITL pick → adversarial convergence at 95)
│   ├── intro/                   # /social-flow:intro — channel intro video (4 concepts HITL → character acting → name reveal + sonic logo → 90-point convergence)
│   ├── setup-threads/           # /social-flow:setup-threads — Threads account setup + API hookup (browser HITL — signup·branding·Meta app·60-day token, state detection & resume)
│   │   └── references/          #   setup-playbook.md (CDP recipes · token exchange · 60-day renewal)
│   ├── setup-instagram/         # /social-flow:setup-instagram — Instagram account setup + API hookup (browser HITL — professional conversion · Instagram Login OAuth · 60-day token)
│   │   └── references/          #   setup-playbook.md (UID reserved-variable trap · tester invite path)
│   ├── setup-tiktok/            # Desktop OAuth, inbox drafts, Direct Post limits and channel-scoped credentials
│   │   └── references/          #   api.md (official endpoints, review limits and recovery)
│   ├── setup-youtube/           # /social-flow:setup-youtube — YouTube brand channel setup + API hookup (browser HITL — advanced-features verification → channel creation → refresh_token, multi-day resume)
│   │   └── references/          #   setup-playbook.md (loopback listener · production-stage 7-day expiry trap)
│   ├── datago/                  # /social-flow:datago — open-data research → collection → seed records
│   ├── ingest/                  # /social-flow:ingest — screen recording (+voice) → timeline (recording control · STT · scene boundaries · keyframes)
│   ├── story/                   # synopsis and detailed story
│   ├── prompt/                  # image and video prompts for directed shots and legacy calls
│   ├── glossary/                # read-only production terms
│   ├── storyboard/              # scenario preview → character/prop/location sheets → complete scenes → shots → bundled review HTML + check; stops before media generation
│   │   └── references/          #   scenes-schema.md (§structure — sequences · scenes · shots) · structure-contract.js (the rules storyboard_apply · check-scenes.js · storyboard.html share) · directing-grammar.md · motion-slide-template.html (studio ground · slab material · rendered object) · slide-design.md (look · motion tokens · the slide-reviewer rubric) · check-slide.js · rendered-object.md + bake-object.py (an SDF-raymarched object baked to a frame sheet, numpy + Pillow, ₩0 an episode) · blender-objects.md + bake-blender.py (the mesh recipe path-traced by Blender Cycles into the same sheet — real cast shadow, minutes of local GPU per cut, `--probe` forecasts them)
│   ├── produce/                 # /social-flow:produce — stills (§1.5) → clips → slides (§3.6) → video build + per-platform text
│   │   └── references/          #   build-reel.sh (subtitle-free master; `SUB_MODE` is a legacy burn-in switch the builder ignores) · speedup.sh (required final pace pass, 1.0 default, ≤6.2 chars/s) · bgm-bed.sh · bgm-scoring.md · video-template.html · render-motion-slide.mjs (motion slide → one clip per reveal group, no npm dependency) · QA harness
│   ├── edit-speech/             # /social-flow:edit-speech — targeted speech corrections for one shot or character (speech_manage · saved TTS plans · not_reviewed)
│   ├── upscale-video/           # /social-flow:upscale-video — local Real-ESRGAN/Lanczos adapters, resumable batches; opt-in LTX re-render
│   ├── generate-cover/          # /social-flow:generate-cover — the episode cover and thumbnail from a moment the cut shows, code-drawn copy, per-platform crops (episode_cover)
│   │   └── references/          #   cover-template.html (copy layout page Chrome captures) · cover-font-data.js (cmap coverage of the bundled CJK faces)
│   ├── autoproduce/             # storyboard workflow → authorized production; scenario presentation does not add an approval pause
│   │   └── references/          #   cost-tiers.md (legacy model ladder; the saved model governs) · prices.tsv (price SoT) · cost-report.sh
│   │                            #   cost-tally.md (per-episode cost ledger convention — shared by storyboard/produce)
│   ├── publish/                 # /social-flow:publish — HITL approval, then platform publishing
│   ├── grow-threads/            # /social-flow:grow-threads — one autonomous Threads growth tick (init plan = standing authorization, repeat via /loop — growth skills are per-platform)
│   │   └── references/          #   growth-playbook.md (tactics SoT) · growth-plan-template.md (plan/state schema)
│   ├── grow-youtube/            # /social-flow:grow-youtube — one autonomous YouTube growth tick (comment replies · metrics · queue refill authoring · queue publishing · velocity watch → breakout handoff — only items marked queue: ready by a human or by auto-authoring)
│   │   └── references/          #   growth-playbook.md (evidence-grade notation SoT) · growth-plan-template.md
│   ├── grow-instagram/          # /social-flow:grow-instagram — one autonomous Instagram growth tick (comment replies · skip/watch metrics · queue refill authoring · queue publishing — Reels go out only with queue_instagram: ready + a public URL)
│   │   └── references/          #   growth-playbook.md (two gates · disqualification SoT) · growth-plan-template.md
│   ├── review-recent/           # /social-flow:review-recent — feedback HTML for the last 5 episodes across YouTube/Instagram (funnel · bars · problem→hypothesis→next episode)
│   ├── inspect-content/         # read-only review of existing characters, backgrounds, props, scenarios and shot flow
│   ├── topic-scout/             # /social-flow:topic-scout — market-validated YouTube topics (5× channel median · chart HTML) + an SNS issues section (Threads/X/Instagram mentions · trending searches)
│   └── platform-guide/          # knowledge skill — platform grammar · video specs · Korean style SoT
│       └── references/          #   platform-playbook.md · korean-style.md · check-style.py (style check) · check-meta.js (YouTube meta check) · extract-text.js · formats.js + format-lint.js · pipeline.js + pipeline-lint.js · skill-lint.js · reply-gate.md · safezone-landscape.md
├── agents/
│   ├── episode-writer.md        # synopsis and detailed story
│   ├── episode-director.md      # scenes, shots and camera direction
│   ├── episode-implementer.md   # image and video prompts
│   ├── brand-reviewer.md        # adversarial review of profile images & intro videos (95/90-point convergence loops when requested)
│   ├── content-reviewer.md      # adversarial pre-publish verification (one read at produce §10 on publish-bound episodes; plan mode on request)
│   ├── growth-post-reviewer.md  # adversarial review of growth-loop copy (AI tells · context — score recorded as evidence)
│   ├── slide-reviewer.md        # adversarial review of a rendered motion slide (design craft · no generated look · motion meaning · legibility — on request since 0.50.0; the flow uses check-slide.js and the author's sheet read)
│   └── storyboard-reviewer.md   # adversarial storyboard review, 8 modes — the flow calls narration and vocabulary (the spoken sentences alone, handed inline, on request, ≤3 reads) and, unattended, one batched scenario read; copy / scene / camera / sound / image stay for reads the user asks for by name
├── apps/
│   └── shoot-console/           # macOS SwiftUI recording console for the shooting-script flow (built locally via build-app.sh)
└── data/                        # content data root (see data/README.md)
```

## Local storyboards

Episodes are saved only under `data/<channel>/episodes/<topic>/`. Open
`storyboard/storyboard.html` to review the board. Research, scenarios, approvals,
media and publication logs stay in the local episode directory; no destination
selection or workspace key is required. SNS targets, connection records, genre, models,
visual style, video ratio and format live in the workspace's `.social-flow/models.json`;
each episode snapshots them in `.work/model-settings.json`, and `profile.md` keeps the
channel's tone, theme and pinned character voice IDs (the speech model itself is the saved `models.speech`).

<a id="mcp-tools"></a>

## MCP tool surface (220 tools)

`project_manage`: options · status · init · update · episode. Local project setup
with genre, models, style, ratio, format and SNS records; no generation or publishing.

**Credentials and tool settings determine which tools appear in `tools/list`.** The publish, review and insights tools
(`threads_draft_create` · `threads_review_submit` · `threads_publish` · `instagram_publish` · `facebook_publish` · `facebook_comment` ·
`youtube_publish` · `threads_insights` · `instagram_insights` · `youtube_insights` ·
`threads_search`) are exposed **only for platforms whose credential file exists** —
evaluated at list time, so adding a token makes them appear without restarting the
server. Explicit tool-disable settings can reduce that list further. Hidden tools still have live handlers:
calling one directly returns a missing-token error rather than failing silently.
`content_feedback`, `youtube_topic_scout`, and `sns_issue_scout` sit outside the
platform gate and stay listed without tokens — the YouTube scout needs
`YOUTUBE_API_KEY` or channel OAuth at call time, the SNS scout needs
`SERPAPI_API_KEY`, and feedback simply skips the sections it has no token for.
(`youtube_update` is likewise always listed and errors without a token.)

| Group | Tools | Backend |
|---|---|---|
| Research | `youtube_topic_scout` | YouTube Data API — collects channels in your niche, finds videos at 5×+ their recent-upload median, and extracts topic phrases from titles (`YOUTUBE_API_KEY` first, else OAuth `youtube.readonly`) |
| Research | `sns_issue_scout` | SerpApi Google search with `site:threads.com` · `site:x.com` · `site:instagram.com`, collecting recent posts and counting topic phrases that recur across posts and platforms (+ Google trending searches). **A mention list with no engagement counts** — don't mix it into the same table as YouTube multipliers. Threads keyword search only returns your own posts before advanced access, and the Instagram Login API has no public search, so this is the only no-account path that sees all three at once |
| Research | `naver_search` | Naver Open API (25,000 calls/day free — first choice for Korean). 8 types: news·blog·web·cafe·kin (Knowledge-iN)·image·encyc·local |
| Research | `serp_web_search` / `serp_news_search` / `serp_naver_search` / `serp_image_search` / `serp_trending_now` | SerpApi (250 free/month — precision + international). naver takes where=web·news·image·video + a period filter, image takes license/size/aspect filters, trending_now returns per-country Google trending searches (4/24/48/168-hour windows, approximate volume and growth) |
| Research | `stock_search` | Free stock photos and clips — Pexels · Pixabay (`PEXELS_API_KEY` / `PIXABAY_API_KEY`) · NASA Image and Video Library · Wikimedia Commons (no key). Every item returns the `visual.license` block a `visual.source: "stock"` cut stores; Commons is filtered to public domain, CC0 and CC BY. [Stock sources and attribution](docs/stock-media.md) |
| Open data | `datago_search` / `datago_detail` / `datago_file_download` | data.go.kr (no auth — search·detail·raw file) |
| Open data | `datago_file_fetch` / `datago_api_call` | odcloud · apis.data.go.kr (auth key + **per-API usage application** required) |
| Image routing | `image_catalog` / `image_plan` / `image_execute` / `image_status` | Saved image selection, model-specific capability checks, atomic cost reservations, duplicate protection and measured output receipts. [Routing contract](skills/_shared/image-routing.md). Host execution stays external. |
| Image generation | `image_local_generate` | Z-Image Turbo on-device via mflux (**no API key, no network, no billing — a $0 choice for the saved image model**; initial image setup recommends ASTRA GenAI; local mflux is an explicit alternative. Needs Apple Silicon + `uv tool install --python 3.12 mflux`; first call downloads 31GB of weights. No text inside images — Korean jamo break up) |
| Image generation | `ideogram_local_generate` / `ideogram_local_edit` | Ideogram 4.6 Dev open weights on this Mac through the mflux MLX port (**no API key, no network, no bill**; select `{"engine":"ideogram-local","model":"ideogram-4.6-dev"}`). Configure `~/.config/social-flow/ideogram46.json` with the venv `python` and the weights `model` directory. Steps default to 10 for text, 4 with snapback for a one-source edit and 12 without snapback when references are added; `shot_image` and sheet panels always compose at 12. About 35 GB peak memory. Weights are non-commercial unless the business earns under US$1M a year. Use GPT Image 2 for readable text |
| Image generation | `mlx_image_generate` / `mlx_image_edit` | MLX Core / mlx-serve on loopback (**no vendor bill**. Optional local lane — initial image setup recommends ASTRA GenAI. Inspect actual Hangul. Model-specific edit/variation/alpha contracts apply. Fail closed if :11234 is down; this plugin never launches the app. `brew install --cask mlx-core`) |
| Gemini images | `gemini_image_text2img` / `gemini_image_img2img` | Select `gemini-image` for Nano Banana 3, 2.1, 2, 2 Lite or Pro. Generate a PNG or edit from ordered inputs. Nano Banana 3 also offers transparency and upscaling to 8K. [Models, prices and API examples](docs/research/2026-12-13-gemini-media/). |
| Image generation | `gpt_image_text2img` / `gpt_image_img2img` | OpenAI GPT Image (OPENAI_API_KEY — **saved selection takes precedence**: model-dependent sizes, up to 16 references, mask inpainting, usage receipts; GPT Image 2 transparent output is preview) |
| Google Flow | `flow_prepare`, `flow_session` | Sync approved images, link characters and run approved shots with Ego Lite. Check live credits, review native audio and resume by request ID. [Workflow, evidence and limits](docs/blueprints/006-google-flow-video/implementation.md). |
| Video routing | `video_catalog` / `video_group_preview` / `video_group_apply` / `video_plan` / `video_approve` / `video_execute` / `video_status` | Saved model selection, adapter validation, atomic episode budget reservations and durable request receipts. `video_catalog {engine, operation}` returns an engine's parameter schemas, shared names apart from an adapter's own, and a plan's `engine` and `model` are checked against the saved selection (the image and music catalogs and plans take the same). Each scene plan (or an explicitly selected shot) runs only after the user's yes (`video_approve`), or their approval of every shot (`auto:true`). [Routing contract](skills/_shared/video-routing.md). A spoken cut needs a voice lane — `reference` (`astra_genai_scene`, `astra_genai_msr`, `seedance_reference`, `fasth3_omni_reference`, `minimax_reference`, `heygen_reference` take a per-character voice sample) or `supplied` (the audio2video tools, `ltx_api_audio2video` included, animate a pinned TTS track); adapters with `voice.dialogue` set to `requires_model_generated_scene_voice` can speak with explicit permission to generate the voice. Gemini Developer API Veo previews, the legacy `omni` engine and Seedance 1.x left the plugin on 2026-10-31 because none takes a voice reference: a saved choice of one reports `migration_required`, and their existing clips stay reusable. |
| Local video upscale | `video_upscale_catalog` / `video_upscale_start` / `video_upscale_job` | Adapter-based local Real-ESRGAN restoration or Lanczos resize, including 4K batches. Detached jobs expose progress/cancel/resume, preserve source frames and encoded audio, verify hashes and write per-clip receipts. No character settings, API calls or automatic downloads. Does not change storyboards or assemble the master; continue with produce when requested. [Setup and workflow](skills/upscale-video/SKILL.md). |
| Character portrait library | `modelark_portrait_register` (skill `register-seedance-portrait`) | Registers or reuses the selected sheet image, saves its reviewed asset ID in identity.md and supplies it to Seedance. Requires BytePlus OpenAPI management credentials and the corresponding library entitlement. |
| Video generation | `seedance_text2video` / `seedance_img2video` / `seedance_reference` | Dreamina Seedance 2.x (ARK_API_KEY, BytePlus ModelArk — 2.5 and 2.5 Flash up to 30s, 2.0 up to 15s, minimum 4s; standard 2.5 and 2.0 reach 4K, Flash reaches 720p, 7 aspect ratios, up to 30 reference images plus reference audio — a character's fixed voice (`referenceAudioPaths`) — plus reference video (`referenceVideoPaths`): an optional 3D previz as `Video 1`, the vendor's clay-model reference — a generated cut may pre-render in Blender or three.js first (user directive 2026-09-11, optional since 2026-10-18), so the camera path and timing land as planned; a local clip is served through `MEDIA_UPLOAD_URL` or a cloudflared quick tunnel for the life of the task. On 2.5 and Flash the reference route also accepts edit or extend. Audio can be turned off. Seedance 2.x rejects real human faces, so photoreal real-person sources go to an LTX lane. Every generated cut uses the saved video model and resolution (`PRODUCTION.videoModel`, from `.social-flow/models.json`); a per-cut change is an explicit user exception in `PRODUCTION.modelSettings.overrides`. The storyboard forecasts that model's cost. Which engine when: [decision table](skills/produce/references/video-model-selection.md)) |
| Local speech | `tts_local_voxcpm2` | Offline Apple Silicon VoxCPM2 speech, voice design, reference cloning and continuation. [Setup](skills/_shared/tts-routing.md#local-voxcpm2-on-apple-silicon) |
| Video references | `fasth3_omni_reference` | MiniMax H3 REF2VA (30 steps by default) and FastH3 Omni (8 steps) on MLX-Serve. Both generate video with sound from image, video and audio references. [Setup and adapter contract](docs/fasth3-omni.md) |
| Gemini Omni | `gemini_omni_text2video` / `gemini_omni_img2video` / `gemini_omni_reference` | Select `gemini-omni` for Omni 1.2 Flash. Channel assets can use text alone. Episodes use frames or up to six guide images. Speech requires explicit consent to a generated voice. [Video setup](skills/_shared/video-routing.md#gemini-omni-12-flash). |
| Google Cloud Veo | `veo_text2video` / `veo_img2video` / `veo_reference` / `veo_extend` | Veo 3.1 Standard, Fast and Lite in us-central1. Supports native scene sound and external narration. [Model setup and examples](skills/_shared/video-routing.md#ltx-and-google-cloud-veo). |
| Meta Muse Video 2 | `muse_text2video` / `muse_img2video` / `muse_reference` / `muse_audio2video` / `muse_extend` | Official Meta Model API v1 (`muse-video-2.0`, `META_MODEL_API_KEY`). 4–30 s 720p 24 fps MP4 with native audio, up to 20 ordered images (`@ImageN`), 5 videos (`@VideoN`) and 5 voice samples (`@AudioN`), plus `muse_extend` continuation. `muse_audio2video` is standalone/channel-asset only and blocked on episode boards. [Prompt guide](skills/generate-cut-videos/references/prompt-muse.md) · [Blueprint](docs/blueprints/010-muse-video-2/blueprint.md). |
| Alibaba HappyWan (fal.ai) | `wan_text2video` / `wan_img2video` / `wan_reference` / `wan_edit` / `wan_extend` | fal.ai Queue API (`happywan`, `FAL_KEY`). 2–45 s MP4 at 480p/720p/1080p with optional native audio (`audio`), up to 50 images (`Image N`), 10 videos (`Video N`, 24–60 fps, ≤ 45 s combined), and 10 WAV/MP3 voice/audio clips (`Audio N`, ≤ 15 MB, ≤ 45 s combined). `wan_edit` and `wan_extend` bind `sourceVideoPath` as `Video 1` and extra videos as `Video 2..10`. [Prompt guide](skills/generate-cut-videos/references/prompt-wan.md) · [Blueprint](docs/blueprints/011-hosted-video-muse-kling-wan/blueprint.md). |
| Kuaishou Kling 4.0 / 4.5 (fal.ai) | `kling_text2video` / `kling_img2video` / `kling_reference` / `kling_draft_upgrade` / `kling_voice_register` | fal.ai Queue API (`kling-4.0`, `kling-4.5-preview`, `FAL_KEY`). Kling 4.0: 3–30 s at 720p/1080p/4k with optional HDR, `multiPrompt`, up to 7 Elements (`@Element1..7`, ≤ 3 video Elements), 10 frames/images (including ≤ 8 middle frames), 5 videos (`@Video1..5`, ≤ 30 s combined), and 3 pre-registered voice IDs (`@Voice1..3` or bound on Elements via `kling_voice_register`, `$0.007`/creation). Kling 4.5 Preview: 3–45 s 480p Draft / 1080p plus `kling_draft_upgrade` (`{ draft_id }`, 14-day window). [Prompt guide](skills/generate-cut-videos/references/prompt-kling.md) · [Blueprint](docs/blueprints/011-hosted-video-muse-kling-wan/blueprint.md). |
| Higgsfield storyboard video | `higgsfield_scene` via `video_plan` / `video_approve` / `video_execute` / `video_status` | Seedance 2.5, Flash and MAGI 2. The remote GenAI gateway uploads storyboard assets, quotes the complete scene in workspace credits and submits the approved provider quote once. [Settings and recovery](skills/_shared/video-routing.md#higgsfield-storyboard-scenes) |
| Local LTX Desktop | `ltx_desktop_text2video` / `ltx_desktop_img2video` / `ltx_desktop_audio2video` | Select `ltx-desktop-local` for the machine running the plugin. Query `video_catalog {engine:"ltx-desktop-local"}` for downloaded models, then use the normal episode video workflow. [Setup](skills/_shared/model-settings.md#first-setup-video-type-then-media-models) |
| Hosted video vendors | `ltx_api_img2video` / `ltx_api_audio2video` / `minimax_img2video` / `minimax_reference` / `heygen_img2video` / `heygen_reference` | One common layer (`vendor-video.ts`: one paid submit, a durable job ID, polling, download) with an adapter per vendor. Save `{engine:"ltx-api"\|"minimax"\|"heygen", model, resolution, operation}` and episodes plan with `video_plan` as usual: silent shots take the image lane, spoken shots the `reference` lane (MiniMax H3, HeyGen Video 1: the cast's panels, the start image as the last picture and the speaker's voice sample) or LTX audio-to-video (the pinned TTS track). Neither MiniMax nor HeyGen can pin a first frame beside voice samples. Keys: `LTX_API_KEY`, `MINIMAX_API_KEY`, `HEYGEN_API_KEY`. [API schemas](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-18-video-model-api-schemas/README.md) |
| Video generation | `ltx_video_generate` | MLX Core / mlx-serve (24fps rgb8 muxed to mp4 with ffmpeg. Default 768×1280, RAM-capped at 768 MiB decoded RGB, MLX-Serve's own limit. Not the default path and not on the Seedance face-policy table. Pack install, request grid and measured render times: [LTX 2.5 runbook](docs/mlx-ltx-2.5.md)) |
| Video generation | `astra_text2video` / `astra_img2video` / `astra_keyframe_video` / `astra_audio2video` / `astra_ic_lora` / `astra_video_upscale` / `astra_video_retake` | ASTRA video API (`ASTRA_VIDEO`, self-hosted LTX-2.5 — **our own box, so no per-call bill and no vendor policy**, but it renders ONE job at a time: 66–184s each plus queue, which makes it the batch lane rather than the interactive one. Seven tools over the server modes; `tier` picks generate·guided·guided_fast·guided_hq, and `astra_ic_lora` runs one reference still or clip through an IC-LoRA adapter (adapters, `guidance`, `conditioning_mask`, `skip_stage_2`, `{name, strength}` lora entries and `generateAudio` are live since the 2026-10-17 server change). The only lane with `lora` adapters (`cinemagraph` · `slow-motion`, generate only), with a keyframe mode that passes through 2–8 supplied stills at chosen frame indices, and with a retake mode that re-rolls one time span of an existing clip. `astra_video_upscale` doubles a clip through the `pixel-upscaler-x2` adapter, sizing the request from the clip and copying its soundtrack back; it is a generative re-render for sources up to about 512×896 ([upscale-video](skills/upscale-video/SKILL.md)). Length is frames (8k+1, 25–361 on every mode, the server's published ceiling); `duration` in seconds is converted to the nearest 8k+1 by the tool. `astra_video_capabilities` reads the live server's own limits; sizes sit on a 64-pixel grid with a 2,064,384-pixel ceiling, so 9:16 is **1024×1920** — 1088×1920 exceeds the area ceiling at every frame count, and 1080×1920 is off-grid. Clips carry 48kHz stereo AAC; `audio2video` carries the supplied sound re-encoded, rather than a newly generated track. Stereo (2-channel) input is required: mono is refused at upload because it fails in the engine audio encoder. With no duration, numFrames or audioMaxDuration, the client explicitly sends 121 frames (~5.04s) for compatibility because server omission metadata conflicts; `audioMaxDuration: 8` selects 185 frames (~7.71s) at 24fps. `generateAudio: false` strips the sound after generation (same GPU time). `expectLipSync: true` (on-screen speech only) measures with ffmpeg whether the picture moves with the supplied speech and re-renders with a new seed when it does not, up to `maxAttempts` (default 2); it never fails the call and leaves phoneme-level sync, the speaking person and voice identity `not_reviewed`. Which engine when: [decision table](skills/produce/references/video-model-selection.md)) |
| Unified ASTRA GenAI | `astra_genai_text2video` / `astra_genai_img2video` / `astra_genai_text2img` / `astra_genai_edit` / `astra_genai_msr` / `astra_genai_audio2video` / `astra_genai_scene` / `astra_genai_video_status` | Separate `astra-genai` engine and `ASTRA_GENAI_API_KEY` gateway token. Every video request goes through the gateway's common API (`POST /v1/generations`, `GET /v1/generations/{id}`). `astra_genai_scene` renders a storyboard scene of 1–8 shots as one scene-mode request with a placeholder prompt, checked by `POST /v1/generations/validate` and recovered by replaying its request ID. LTX text/image video, MSR with up to four subjects plus a background (speech and effects rendered natively; subjects 1–2 take the speaker's pinned voice sample by default when the gateway supports it), and Z-Image text/img2img/inpaint with optional prompt expansion. `astra_genai_audio2video` animates supplied speech: the clip is as long as the audio (up to 361 frames), mono or stereo input at a 7350–96000 Hz AAC standard rate, sent as a data URI of at most 15,000,000 base64 characters or an HTTPS URL. Distilled T2V and plain I2V accept LoRAs from the active backend catalog. I2V and A2V accept up to eight timed images including the endpoints when the gateway advertises them. Managed plans require an explicit cost reservation. [Configuration and recovery](skills/_shared/astra-genai.md). |
| ASTRA GenAI job history | `astra_genai_jobs` | Read-only list of the token's recent gateway jobs (`GET /v1/jobs`), newest first, for a request whose response was lost before a job ID or result arrived: queued, running, succeeded, failed or cancelled, with the error code and a status URL. `gateway` picks `main`, `image`, `speech` or `desktop`, each with its own URL and key where configured. Rows carry no prompt; match by endpoint, model and time. A gateway older than the route answers with active jobs only and `history:false`. It never submits, downloads or reconciles a receipt. |
| ASTRA GenAI model-bound gateway | `astra_genai_catalog` / `astra_genai_image_generate` / `astra_genai_image_edit` / `tts_astra_genai` / `astra_genai_desktop_text2video` / `astra_genai_desktop_img2video` / `astra_genai_desktop_audio2video` / `astra_genai_desktop_extend` / `astra_genai_desktop_retake` / `astra_genai_desktop_keyframes` / `astra_genai_desktop_status` | Explicit `astra-genai-native` image, `astra-genai` speech and `astra-genai-desktop` video engines on the newer gateway (same `ASTRA_GENAI_URL` and `ASTRA_GENAI_API_KEY`; `ASTRA_GENAI_IMAGE_URL`/`ASTRA_GENAI_SPEECH_URL` with their `_API_KEY` send model-bound images or speech to another gateway). Desktop can use its own `ASTRA_GENAI_DESKTOP_URL` and `ASTRA_GENAI_DESKTOP_API_KEY`. The catalog lists installed aliases and LoRAs; see `skills/_shared/astra-genai.md` (Model-bound gateway). |
| ASTRA upload management | `astra_video_list_uploads` / `astra_video_delete_upload` | List uploads with no arguments; delete one with `uploadId` after user approval. Requires `ASTRA_VIDEO` and server endpoint support. Uploads expire after 24h, with 200 files per key. Unsupported endpoints and invalid responses return errors; live verification is pending. |
| Common speech routing | `tts_catalog` / `tts_plan` / `tts_execute` / `tts_status` | Inspect models, save a take, execute by plan ID and read its receipt. Existing `tts_route` calls share the same execution and replay checks. [TTS layers and recovery](skills/_shared/tts-routing.md). |
| Optional checked narration | `tts_generate_checked` | Legacy single-take synthesis wrapper with no automatic listening, scoring or retakes. New production executes saved TTS plans and records `not_reviewed`. |
| Host media review | `host_review`, `acting_review`, `tts_review_acting`, `tts_review_final` | On request: prepare local media and record the executing host LLM’s actual observations; findings are evidence, not a delivery gate. No external evaluation API. Sampled frames support composition only; unsupported playback or listening stays unverified. |
| Pronunciation dictionary | `tts_elevenlabs_dictionary` | Creates Korean alias rules and returns pinned dictionary/version IDs for `pronunciationDictionaryLocators`. Keep the source name intact and test the actual pronunciation. |
| Voice identity design | `tts_voice_design` | Create a stored Gemini voice from age, timbre and accent, or remix `baseVoice`. Saves a WAV preview, reusable `voice_` ID and provider usage receipt. See [voice design](skills/_shared/gemini-voice-design.md). |
| Character identity | `character_manage` | Creates or updates a shared character's `identity.md`: name, gender, species, age, role, summary and height are required arguments, every other field is optional, and the tts block and prose stay. Refreshes the sheets and reports the pending basics, missing face/front/back panels, an unselected voice and a sheet whose proportions hold no head count (`missing.headCount`). No paid calls. |
| Character panels | `character_panel` | Draws a face close-up or a headless front or rear view from `identity.md`. The body views use a fitted T-shirt and short mid-thigh shorts where practical so later shots can use the character's build and proportions. Use `wardrobe:"character"` for a sheet that needs the established costume. Runs the saved image model, records `panels.json` and refreshes the sheets. Warns `head_count_missing` when the sheet's proportions hold no head count ("7.5 heads tall", "3등신"), which `shot_image` needs to size the face panel's head against the headless body. |
| Character voice auditions | `character_voice_audition` | Every new character sheet uses ElevenLabs `eleven_v4`. Look up a matching voice, generate and pin one sample, or offer three recordings for a requested comparison. |
| Voice generation | `tts_generate` / `tts_multi_speaker` / `tts_gemini_38` / `tts_list_voices` | Gemini TTS (GEMINI_API_KEY — curated and live library voice lookup, automatic language detection, saves mono 24kHz wav). `tts_gemini_38` uses the Interactions API for turn-level style, inline vocal events, and two-speaker backchannels. |
| Voice generation | `tts_elevenlabs_generate` / `tts_elevenlabs_dialogue` / `tts_elevenlabs_voices` | ElevenLabs (`ELEVENLABS_API_KEY`). Only `eleven_v4` is allowed for speech. Square-bracket acting tags, Stability/Similarity and timestamped output; no style/speed slider or SSML. Voice listing supports language/gender/accent filters, pagination and preview URLs. Supports /IPA/, documented 3-letter language codes, optional neighbor request IDs, PVC-as-IVC and Enterprise zero retention. Prefer ≤2,000 characters per Dialogue request; the 10,000 model ceiling is not a reliability promise. [v4 API contract](skills/_shared/elevenlabs-v4.md). Use current API pricing and save actual usage. |
| Sound effects | `sfx_elevenlabs_generate` | ElevenLabs text→SFX (ELEVENLABS_API_KEY — `eleven_text_to_sound_v2`, 0.5–30 s, prompt influence, seamless loops for room-tone beds). The endpoint has no WAV format, so the server asks for PCM and writes the RIFF header itself: a mono 48 kHz WAV the builder reads directly, plus a `.json` provenance sidecar (tool, model, prompt, seconds, request id, date, rights). The storyboard names each effect in `window.SFX` and points shots at it with `sound.sfx`; produce generates each id **once into the channel catalog** (`assets/audio/sfx/<id>.wav`) and later episodes reuse it at $0. $0.12 per minute of generated audio on every plan; the Free tier is non-commercial. Which cuts get one: [scenes-schema §sound effects](skills/storyboard/references/scenes-schema.md#sound-effects-windowsfx-soundsfx) |
| Speech recognition | `stt_local_transcribe` | Qwen3-ASR on-device via mlx-qwen3-asr/MLX (**no API key, no network, no billing — the default Korean STT**. Needs Apple Silicon + `uv tool install --python 3.12 "mlx-qwen3-asr[aligner]"`; the first call downloads ~3.4GB of weights. ingest runs the same engine and falls back to whisper.cpp without it) |
| Music routing | `music_catalog` / `music_plan` / `music_execute` / `music_status` | Read the ACE generation route. `music_plan` returns a pending host handoff and composes a storyboard cue's brief from its roles, direction and named sections, or returns a planned audience effect's description. Attach the selected ACE download and song ID to the storyboard. Use `music_status` for historical provider receipts. [Contract](skills/_shared/music-routing.md) |
| Google Lyria adapters | `music_generate_song` / `music_generate_clip` / `music_generate` / `music_generate_advanced` / `music_list_options` | Historical Lyria contracts. `music_list_options` suggests genres and instruments for a new ACE brief. |
| ElevenLabs adapter | `music_elevenlabs_generate` | Official Eleven Music v2 / v2.5; prompt or composition plan. `ELEVENLABS_API_KEY` |
| sunoapi.org tools | `suno_generate` / `suno_generate_lyrics` / `suno_credits` | sunoapi.org third-party V6 family, not Suno Platform. `suno_generate_sound` is refused: the provider documents no way to fetch a finished sounds task. `SUNO_API_KEY` |
| Local MLX music | `mlx_music_generate` / `music_stable_audio_generate` | MiniMax Music 3 through MLX-Serve and Stable Audio 3 Medium through its MLX CLI. [Model settings, inputs and examples](skills/_shared/music-routing.md#historical-recordings) |
| 3D | `mlx_3d_generate` | MLX Core / mlx-serve (GLB from an image, consumed by the offline HTML mesh slide lane) |
| 3D previz | `blender_scene_read` / `blender_scene_build` / `blender_camera_set` / `blender_object_animate` / `blender_pose_key` / `blender_motion_import` / `blender_render_previz` | **Optional before a generated video cut** (user directive 2026-09-11, optional since 2026-10-18) — the same plan renders in three.js through `previz-template.html` + `previz-runtime.js` when Blender is not installed. The local Blender, headless (**no API key, no network, no add-on, no GUI** — needs Blender 4.2+). Reads a .blend; builds a set of grey proxies — a person is a jointed mannequin on a 19-bone rig — plus dog·car·box·cylinder·sphere and GLB imports at the cut's frame range and resolution; places and keys the camera by location, look-at target and lens in metres, degrees and mm; keys objects and people's roots through space; poses a person by channel (raise, elbow, knee, bow …) or retargets a BVH/FBX motion-capture clip onto it, scaled, faced and floored; renders a clean H.264 previz plus stamped stills in Workbench or Eevee. Camera, blocking and body timing as numbers, iterated for free before any paid generation, then handed through `video_plan` → `video_execute` as the reference video of a Seedance 2.x cut — the hand-off (previz → camera and timing, still → first frame, sheets → look, prompt → acting) is in [blender-previz.md](skills/storyboard/references/blender-previz.md) §6 |
| Growth review | `threads_draft_create` / `threads_review_submit` | Persist drafts and quote-grounded voice/purpose/flow reviews; no model API calls |
| TikTok | `tiktok_auth` / `tiktok_creator_info` / `tiktok_upload` / `tiktok_publish` / `tiktok_status` / `tiktok_videos` | Channel-scoped Desktop OAuth, inbox draft upload, conditional Direct Post, durable upload receipts and public video metrics. [Setup and review limits](skills/setup-tiktok/SKILL.md). App approval and creator consent are required; browser login is insufficient. |
| Existing subtitles | `facebook_captions` | List or add language tracks on an owned Facebook video/Reel without republishing; preserve existing locales and default language. |
| Publish | `threads_publish` / `instagram_publish` / `facebook_publish` / `facebook_comment` / `youtube_publish` / `youtube_update` | Direct platform API calls — **exposed only for platforms with a credential file**, except `youtube_update`, which is always listed and errors without a token; it edits title/description/tags/visibility of an already-uploaded video and is the only way an upload goes public (`youtube_publish` starts `private`) |
| Comment inbox | `sns_comment_inbox` / `sns_comment_reply` / `sns_comment_moderate` | Cross-platform normalized inbox · replies · hiding (no deletes). Inbox and replies cover all 4 platforms; hiding excludes YouTube (its API only offers held-for-review, which means something else) |
| Story planning | `story_intensity_plan` / `story_catharsis_plan` | Read-only planning. Select pressure and intensity to get a question and escalation beats, or select a goal or named payoff pattern to get its setup, turn and visible outcome. The author fits the result to the premise, tone and format. |
| Storyboard | `storyboard_sequence` / `storyboard_scene` / `storyboard_shot` / `story_cliche` / `story_music` / `shot_characters` / `shot_dialogue` / `shot_icons` / `shot_image` / `shot_prompt` / `storyboard_read` / `storyboard_apply` / `composition_check` / `storyboard_check` / `scenario_check` / `story_opening_review` | A new board is written in order: sequences → scenes → one-sentence shot stories (`story_cliche` records the researched clichés the story uses, recommends or declines in `window.CLICHES`: applied by default on drama, comedy and romance, on other types only what the user picked), then each shot's characters (two at most, with a third cast member in view as a bystander and unnamed people as extras) → each character's lines, then each scene's music decision (`story_music`: score with a cue or none, each with its reason), then each shot's direction attributes. An image request can compose the opening and closing images from the cast, place and props. A video request compiles the current scene and its ordered shots with `video_plan`. Inside an episode `storyboard_sequence` starts the board, and `storyboard_scene`/`storyboard_shot` continue a story-first one, only once `storyboard/cast.json` names its characters, each with an existing `assets/characters/<id>/identity.md` and, unless `voiceOnly`, its face, front and back sheet panels (`cast_required` · `cast_source_missing` · `character_panel_missing`). `storyboard_read.boundaryReview` exposes every playback join as unverified editorial evidence; follow [shot boundary decisions](skills/storyboard/references/shot-boundaries.md) before images. It never merges or blocks production. The episode board as sequences → scenes → shots (`window.STRUCTURE` beside the flat `SCENES` produce reads), plus the scenario input contract. `read` returns the tree at four levels; `apply` writes or patches the board and refuses only an unreadable board or a story-order violation; `storyboard_check` runs the structure rules plus the full `check-scenes.js` contract; `scenario_check` checks inline synopsis options or scenario files. `story_opening_review` prepares blind packets, records the review and reserves an edit for an above-ceiling opening. Local files only — the board rules live in [structure-contract.js](skills/storyboard/references/structure-contract.js), shared with the checker and approval page |
| Episode cover | `episode_cover` | The cover and thumbnail platforms show in grids, search and channel pages ([generate-cover](skills/generate-cover/SKILL.md)). `set` records the moment (a clip or video frame, a shot's start image, or an image this episode generated), the copy and why the intended viewer would choose this frame beside its title in `storyboard/cover.json`; `render` makes `output/cover/` locally at $0 — `cover-9x16.jpg` or `thumbnail-16x9.jpg` (plus up to two Test & Compare variants on long-form), crop previews, a phone-size plain/lettered comparison when the main cover has copy, and `render.json` — with headless Chrome laying out code-drawn copy in a bundled font and ffmpeg cropping and encoding under each platform's byte limit; a story-first board also gets `output/video/cover.jpg`. `read` reports fresh or stale against the decision, source and template, and each platform's file. Crops, size, contrast and copy length are warnings; it refuses only unusable input (unknown shot, path outside the episode, copy no bundled font draws, a file over a platform limit). For a landscape shot whose full width matters on a portrait cover, `layout: "wide-in-portrait"` preserves the picture and centers the hook above it. Platform crop values live in `formats.js` `cover`. |
| Capability | `capability_status` | What this machine has configured, grouped by capability with an "N of M" count, plus the env var that would unlock each missing provider. Call it before planning anything that spends money — otherwise a missing key only surfaces when the call fails, after the plan was built around it. Reports configuration, not reachability |
| Check | `sns_account_check` | Batch /me check across tokens (token values never shown) |
| Growth insights | `threads_insights` / `threads_search` | Threads insights (account/post metrics) + public keyword search — for grow-threads (`threads_manage_insights` · `threads_keyword_search` scopes) |
| Growth insights | `youtube_insights` | Channel stats + Analytics period metrics (views · engagedViews · average view ratio · shares · subscriber delta) + per-video metrics — for grow-youtube (`youtube.readonly` · `yt-analytics.readonly` scopes). **The 2–3 day lag covers half the response.** Everything Analytics serves — the channel window, each video's `period` block, `shares`, `averageViewPercentage` — runs 2–3 days behind at day granularity, so sharing cannot be read in the first hours. Each video's `lifetime` block (views · likes · comments) is the Data API's public counter and carries no lag; that is what the velocity watch samples. It is a cached counter that can sit still on a fresh video, so one low reading is not a verdict — the threshold comes from the channel's own growth-log, not from a number written here |
| Growth insights | `instagram_insights` | Account period metrics (reach · views · profile visits · saves) + per-media metrics — Reels alone carry `reels_skip_rate` and `ig_reels_avg_watch_time` (hook/retention verdicts). For grow-instagram (`instagram_business_manage_insights` scope; follower count comes from the profile field) |
| Growth insights | `content_feedback` | Scores the last N episodes (default 5) against channel medians, split YouTube/Instagram, and writes a funnel/bar HTML to `data/<channel>/growth/review-recent.html`. Share rate is one of the compared axes on both platforms, but the two are not the same number — YouTube divides shares by views because Analytics gives it no reach, Instagram divides by reach — so a rate is read within its own platform. Platforms without tokens just lose their section |

Search tools (`*_search`) share argument names — **`query` · `limit` · `page`**.
Whatever the backend API calls them (`q`, `display`, `num`, `start`), the server does
the mapping. The contract tests enforce this convention, so new search tools use the
same names.

Publish tools have no review gate of their own — **a Threads, Instagram or Facebook call
posts immediately; a YouTube upload starts `private` (`unlisted` stays allowed) and goes public only through
`youtube_update`** — so they run behind the publish skill's HITL approval or inside an approved
standing growth plan. The growth skills' autonomous mode (grow-threads · grow-youtube ·
grow-instagram) publishes without per-post approval, but only inside the
`growth-plan.md` standing authorization approved via HITL at init, and flips a YouTube upload
public the same way once thumbnail and metadata are confirmed. grow-threads
decides its own posting frequency with no daily cap; every outgoing text carries its
`check-style.py` findings and any growth-post-reviewer read as evidence beside the post —
neither a score nor a P0 label gates it (the 95 bar of earlier versions is history). The two video platforms
add one more line of defense — only episodes with a queue marker in storyboard.md go
out, and the markers are per-platform (YouTube `queue: ready` · Instagram
`queue_instagram: ready`). If they shared one key, whichever loop ran first would
consume the marker and the other platform would never publish. Two things set
markers: a human, or — when the plan enables `autoproduce` — the loop itself
authoring one episode when the queue runs dry. Auto-authored episodes become `ready`
when the build finished inside the cost cap with verified facts and a clean build report;
`hold` is reserved for technical, budget or authorization failures, and review findings
(scenario read · narration reads · style · content-reviewer) travel with the episode as
evidence. grow-instagram publishes only with a public HTTPS URL, and with no hosting
configured it disables both publishing and auto-authoring (the loop won't start
tunnels, and it won't spend money making a video with no way out).

Generation tools run **inside this plugin — no external MCP server required**.

The bundled MCP server accepts incoming messages up to **128 MiB**, including
Base64 reference images. Base64 adds roughly one third to the original file size;
this transport limit is separate from model-specific image limits. Older builds
used the MCP SDK's 10 MiB default and could close the connection before a
multi-reference image request reached the provider. Restart the plugin's MCP
server after updating. A host application's own message limit still applies.
Keys cover hosted models: OPENAI_API_KEY for images, GEMINI_API_KEY for Gemini
images, video, voice and music, ARK_API_KEY for Seedance and ELEVENLABS_API_KEY for ElevenLabs.
Local image, STT, music and video tools retain their own capability requirements.
For offline speech on Apple Silicon, select mlx-audio with model VoxCPM2 and configure the local Python interpreter and model directory.

- **Speech uses the saved local VoxCPM2, gateway, Gemini or ElevenLabs model.** Every ElevenLabs
  speech request rejects older model IDs. No failed call silently switches provider.
- **Identity and acting are separate.** Pin each character's voice ID/model and store
  line-specific `acting.direction`/`acting.tags` beside spoken text and subtitles.
  `speech_manage` tracks acting edits as speech revisions. Follow the
  [acting-prompt guide](skills/produce/references/acting-prompts.md).
- **Every channel uses ElevenLabs for new character sheet samples.** Choose a voice
  from `tts_elevenlabs_voices` and generate the character's own line with `eleven_v4`.
  One candidate sets the sheet's `voice.wav` and voice ID. For a requested comparison,
  generate three voices reading the same line and save the user's choice. An unavailable
  provider leaves the sample pending. Episode speech settings apply separately.
- **Raw speech has no automatic quality gate.** Save audio and generation provenance
  with `not_reviewed`. A requested adversarial improvement loop evaluates real audio
  against its stated target and records each finding; it does not become the default.
- **Use WAV for assembly.** Keep provider timestamps and actual generated duration;
  resample sources where required. Attach each line’s audio and let `compose-speech.js` build the single-speaker track for each shot.
- **New music uses connected ACE Music.** `music_plan` prepares a host handoff.
  Existing channel audio is reused first. See the [provider research](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-10-18-music-models/README.md)
  for official contracts, Korean support evidence and third-party boundaries.
- **`tts_multi_speaker` on the flash model often rejects short dialogue scripts**
  (`Model tried to generate text…`). The server does not retry: report the failure, and change
  the model only as an explicit user exception recorded in `PRODUCTION.modelSettings.overrides`
  (`gemini-2.5-pro-preview-tts` accepted the same script when this was verified).
- Lyria's prompt policy filter is touchy — a "lo-fi/vinyl crackle" combination has
  been blocked; plain descriptions of instruments and mood pass.

## Environment variables & credentials

`.mcp.json` passes these through from your shell environment, and the server fills
whatever arrives unset or empty from `~/.config/social-flow/.env` (`<SNS_TOKEN_DIR>/.env`,
`KEY=VALUE` lines, the shell value winning) — the path for hosts without a shell: Cowork,
Claude Desktop, the ChatGPT desktop app. Secrets never go into committed files — with a
variable unset, only the tools that need it return an explicit error and everything else
works.

| Variable | Required for | Default | Purpose |
|---|---|---|---|
| `NAVER_CLIENT_ID` / `NAVER_CLIENT_SECRET` | naver_search | — | Naver Open API (developers.naver.com) |
| `SERPAPI_API_KEY` | serp_* | — | SerpApi key |
| `PEXELS_API_KEY` | stock_search (Pexels) | — | Pexels API key (pexels.com/api — free, 200 requests/hour; NASA and Wikimedia Commons need no key) |
| `PIXABAY_API_KEY` | stock_search (Pixabay) | — | Pixabay API key (pixabay.com/api/docs — free, 100 requests/minute) |
| `DATA_GO_KR_API_KEY` | datago_file_fetch · api_call | — | data.go.kr auth key (My Page on data.go.kr — beyond the key, each API needs a **per-API usage application**. Search/detail/download work without a key) |
| `OPENAI_API_KEY` | gpt_image_* | — | OpenAI API key (platform.openai.com/api-keys — image generation) |
| `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) | `gemini_image_*` · `gemini_omni_*` · tts_generate · tts_multi_speaker · tts_gemini_38 · Lyria generation adapters | — | [Gemini API key](https://aistudio.google.com/apikey). Verify the selected model and billing tier. |
| `GOOGLE_CLOUD_PROJECT` | veo_* | — | Use a project with the Vertex AI API enabled in us-central1. The server uses Application Default Credentials. For local setup, run `gcloud auth application-default login`. |
| `GOOGLE_APPLICATION_CREDENTIALS` | veo_* | ADC discovery | Optional path to a Google credential configuration on the server machine. A short-lived `GOOGLE_OAUTH_ACCESS_TOKEN` takes precedence when supplied. |
| `LTX_DESKTOP_API_KEY` / `LTX_DESKTOP_BASE_URL` | ltx_desktop_* | `http://127.0.0.1:41954` | Native Desktop backend bearer and optional loopback origin. |
| `LTX_API_KEY` | ltx_api_* | — | LTX API bearer key for hosted image-to-video and audio-to-video. |
| `META_MODEL_API_KEY` | muse_* | — | Meta Model API bearer key for `muse-video-2.0` (`https://api.meta.ai/v1`). |
| `META_MODEL_BASE_URL` | muse_* | `https://api.meta.ai/v1` | Optional base URL override for the Meta Model API v1 endpoint. |
| `FAL_KEY` | wan_*, kling_*, kling_voice_register | — | fal.ai API key (`Authorization: Key <key>`) for Alibaba HappyWan and Kuaishou Kling 4.0 / 4.5. |
| `FAL_QUEUE_BASE_URL` | wan_*, kling_*, kling_voice_register | `https://queue.fal.run` | Optional HTTPS override for fal.ai queue submission and 2-segment status/result polling. |
| `FAL_REST_BASE_URL` | wan_*, kling_*, kling_voice_register | `https://rest.fal.ai` | Optional HTTPS override for fal.ai CDN storage upload initiation (`fal-cdn-v3`). |
| `ARK_API_KEY` | seedance_* | — | BytePlus ModelArk API key (ai.byteplus.com/ark — Dreamina Seedance 2.x video. The models require **an account balance over $30 or a resource pack** to activate. The LTX lanes work without this key) |
| `SUNO_API_KEY` | suno_* | — | sunoapi.org API key (https://sunoapi.org/api-key — third-party REST, not Gemini and not an official Suno Inc. API). Unset, `music_*(Lyria)` still works |
| `SUNO_BASE_URL` | | `https://api.sunoapi.org` | Same-spec self-host or regional mirror. Other vendors use different auth/paths — do not point this there |
| `ELEVENLABS_API_KEY` | tts_elevenlabs_* · sfx_elevenlabs_generate · music_elevenlabs_generate | — | ElevenLabs API key (elevenlabs.io/app/settings/api-keys — a restricted key needs the `text_to_speech` permission, plus `voices_read` for `tts_elevenlabs_voices` and the sound-generation permission for `sfx_elevenlabs_generate`). Unset, `tts_generate` (Gemini) still works |
| `ELEVENLABS_BASE_URL` | | `https://api.elevenlabs.io` | Same-spec proxy or the EU residency host (`api.eu.residency.elevenlabs.io`). Normally leave it alone |
| `ARK_BASE_URL` | | `https://ark.ap-southeast.bytepluses.com/api/v3` | ModelArk region endpoint. The video models only exist in ap-southeast-1, so normally leave it alone |
| `QWEN3_ASR_BIN` | | `~/.local/bin/mlx-qwen3-asr` | Local STT executable. With the default uv tool install location there is nothing to set |
| `MLX_SERVE_URL` | mlx_* | `http://127.0.0.1:11234` | MLX Core / mlx-serve HTTP base. This plugin never launches the app; a down server fails closed |
| `MLX_SERVE_API_KEY` | mlx_* on a non-loopback bind | — | Optional bearer. Loopback needs no key unless the server was started with `--api-key-strict` |
| `SNS_TOKEN_DIR` | | `~/.config/social-flow` | Root directory for SNS credentials |
| `MFLUX_ZIMAGE_BIN` | image_local_generate | `~/.local/bin/mflux-generate-z-image-turbo` | Local Z-Image executable |
| `IDEOGRAM46_PYTHON` / `IDEOGRAM46_MODEL_PATH` | ideogram_local_* | `~/.config/social-flow/ideogram46.json` | Venv python with the mflux Ideogram 4.6 port, and the converted weights directory; override the saved file |
| `BLENDER` | blender_* | auto-resolved (Blender.app, PATH) | Blender executable or app bundle for the previz tools |
| `YOUTUBE_API_KEY` | youtube_topic_scout | — | YouTube Data API key (public stats; the OAuth client covers publishing) |
| `SOCIAL_FLOW_YT_CHUNK_MB` | youtube_publish | `8` | Resumable-upload chunk size |
| `HF_HOME` | image_local_generate · stt_local_transcribe | HF default | Hugging Face cache for the local models |
| `MEDIA_UPLOAD_URL` / `MEDIA_UPLOAD_API_KEY` | grow-threads image posts · Seedance reference-video hosting | — | Media hosting endpoint + key. Threads only accepts images as **public URLs**, so local files need somewhere to live. Anything works that accepts `POST` with an `x-api-key` header + raw bytes, returns `201 {data:{url}}`, and serves that url as unauthenticated public GET (the header of `skills/grow-threads/references/upload-media.sh` is the contract SoT). Unset, only the image step turns off — text posts still go out |
| `THREADS_TOKEN_FILE` and friends | | `<SNS_TOKEN_DIR>/conventional name` | Per-platform override of the default (flat) path — not applied to channel directories |

Credential file convention (mode 600, never committed) — `threads_token` ·
`instagram_token` · `facebook_page_token` · `youtube-oauth-client.json`.
**Multi-channel**: per-channel tokens live under `<SNS_TOKEN_DIR>/<channel slug>/`
with the same file names, selected by the publish tools' `channel` argument — with a
channel specified, only that directory is used, with no fallback to the flat tokens
(prevents wrong-account publishing). The flat files are the no-channel
(single-channel/legacy) path. **Only platforms with a file present get their publish
tools listed** (union of flat and channel directories). Issuance and renewal:
`skills/publish/references/token-setup.md`.

**Turning individual tools off**: two layers, env first then the JSON file.

1. Environment (per session — list these in `.mcp.json` `env` so the host passes
   them through). Highest first:
   - `SOCIAL_FLOW_TOOL_<NAME>` — one tool (`SOCIAL_FLOW_TOOL_SUNO_GENERATE=off`)
   - `SOCIAL_FLOW_TOOL_FLAGS` — several tools in one line (`suno_generate=0,seedance_*=off`)
   - `SOCIAL_FLOW_TOOLS` — allowlist; if set, only the listed names/families stay on
   - `SOCIAL_FLOW_DISABLE_TOOLS` — denylist (`suno_*,seedance_*`)
2. `<SNS_TOKEN_DIR>/disabled-tools.json` — a JSON array of tool names, where a
   trailing `*` covers a family. For example `["seedance_*"]` turns off all three
   Seedance video tools while keeping `astra_*` on. Persistent across sessions.

A listed tool disappears from ListTools and direct calls get an explicit refusal.
The JSON file is read per request, so edits apply without a server restart; remove
the entry (or delete the file) to turn the tools back on. A per-tool env override
can turn one JSON-disabled tool back on for that session. Values split on commas
or whitespace; a bare `*` matches every tool.

## Documentation

Follow the [user manual](docs/README.md) from installation through your first episode.
The [configuration guide](docs/configuration.md) explains provider credentials and spending,
and [troubleshooting](docs/troubleshooting.md) covers missing tools and interrupted renders.

## Safety contract (summary)

- **Double HITL gate** — storyboard approval (before production) + publish approval
  (before going public). No publish tool call without approval or an approved standing growth
  plan. Narration reads run on request and their findings sit on the approval screen as evidence
  (the flow forces no review loop); anything they leave open gets its human look there.
- **No fact distortion** — time-sensitive values get two independent sources; ranges
  stay ranges.
- **No cross-post copy-paste** — every platform gets its sentences redesigned.
- **No plaintext tokens** — file-based, account resolved via /me.
- **Generated visuals restricted** — mood shots and the channel's own character only.
  No real people, no national symbols, no staged news footage.

## Intended use

This plugin was built for **operating your own accounts yourself**. Publishing,
comments, and growth loops all use each platform's official API, with credentials you
issue for your own accounts.

- **Platform terms outrank this tool.** Complying with the automation and spam
  policies of Threads, Instagram, Facebook, and YouTube is on you. That's also why
  the growth loops ship with rules against engagement-begging and follow-for-follow.
- **Don't run other people's accounts with it, and don't blast the same post across
  multiple accounts.**
- **Follow AI-generated content disclosure duties** — YouTube has
  `containsSyntheticMedia`; the other platforms have their own rules.
- Generated visuals must avoid real people, national symbols, and staged news
  footage (see the safety contract).

No warranty. What this tool creates, and what happens after you publish it, is your
responsibility (see the disclaimer in LICENSE).

## License

[Apache License 2.0](LICENSE). Copyright 2026 Zeans.


### Generated character voice lock

New character speech uses the selected Gemini or ElevenLabs v4 voice before audio-conditioned
video generation. The older `voice_lock_apply`/v2 speech-to-speech lane is removed.
Existing recordings remain reusable with their provenance. See the
[produce contract](skills/produce/references/voice-lock.md).

### Offline character and storyboard library

`node skills/channel/references/review-library.js data/<channel>` saves a channel
home, `assets/characters/index.html`, `assets/characters/<id>/index.html`,
`assets/props/index.html`, `assets/props/details/<hash>.html`, `assets/locations/index.html`, `storyboards/index.html`
and `storyboards/<episode>/index.html`. The sidebar links to storyboards, character
sheets, prop sheets and background sheets. Prop and background catalogues read each
episode’s canonical `SB_DOC` in `scenes.js` and link back to its storyboard; backgrounds
shared by the whole channel come first, from `assets/locations/<id>/background.json`. All open directly
with file://, with bundled Wanted Sans and no network request. Character sheets
show front/back/face, additional images, identity and voice. Prop detail pages use the
same layout: reference images with their condition variants, identifying facts, continuity
notes and the custody history from `propContinuity`. Episode pages use the
same canonical review renderer; production inputs remain in `episodes/`.
The storyboard list and the channel home use the authored episode title and display
numbered episode names as `EP01 · Title`. Cards show the full rendered cover from
`output/cover/` or a missing-thumbnail placeholder. Rendering a cover with
`episode_cover` refreshes the offline library.
`--check` detects stale/missing exports without writing. Character and storyboard
skills refresh these views before delivery. The optional channel HTTP browser now
opens this library; its previous API browser is at `/legacy`.

See
[local review design](skills/channel/references/local-review-design.md) for the
reference, supported offline behavior and visual verification scope.

### Prop sheets and story-time ownership

Storyboards support independent owners and holders, initial states, atomic transfer/loss/damage events, flashbacks, and per-shot state assertions. The shared offline review has prop sheets and character/time filters. MCP edits require the current file hash; CLI edits also back up the original. See [prop continuity](skills/storyboard/references/prop-continuity.md) for authoring, production snapshots.


### Character-led scenario authoring

New scenarios select characters from the channel library, including narrators, and develop
actions, dialogue and narration together. `scenario-v2` separates evidence, fiction and adapted
content; fictional events need internal consistency, not search quotas or fabricated sources.
`story-v2` reviews observable performance before camera work and keeps speech in the existing
`narration[]`/`speaker` production contract. See the [authoring and review contract](skills/storyboard/references/character-scenarios.md).
Existing unversioned scenarios and story-v1 boards retain their checks.

### Structured character identity

A character's required items are its basics (name, gender, species, age, role, summary,
height), the face/front/back sheet panels and a selected voice; personality, speech,
acting, story, continuity and the other body fields are optional and may be omitted.
`character_manage` writes the identity with the basics as required arguments, and
`character_panel` draws each panel from that identity, so height, weight and build reach
every image. The head count in `physical.proportions` ("7.5 heads tall") is what sizes the
head against the body: `shot_image` states it in every shot that shows the body, since the
face panel is a close-up and the body panels are headless. The sheet warns about missing panels or voice, `shot_image` refuses a missing panel and the
compiler refuses a handoff without a voice for a character with lines. Follow [the character contract](skills/channel/references/character-identity.md).
Existing sheets need explicit migration; legacy storyboards remain readable.

## Shot dialogue and later corrections

New storyboards assign stable line ids, explicit speakers (narrator included) and delivery
modes. `speech_manage` lists, prepares, patches and binds audio to dialogue, and plans video
from adapter capabilities. Per-line `acting` separates situation, intent, emotion, vocal and
visual direction from the pinned character voice, with optional reaction time before/after
speech. `plan_audio` returns the line-bound `ttsPlan` fields, generator arguments and unsupported-control
warnings; production uses those arguments instead of repeating one generic character tone.
Video prompts use the same beat and a matching source-image state. Distinct emotional beats
are not concatenated by shared image and sliced at arbitrary audio boundaries.
`edit-speech` repairs a requested shot/character without replacing
unaffected takes. Speech generation has no automatic listening or human approval gate;
outputs are marked `not_reviewed`. File, voice and timing provenance remain required.
On-screen speech comes from a fresh audio-conditioned take or native model speech. Off-screen narration can use a separate recording. Changing visible dialogue requires a fresh take. See the [speech contract](skills/produce/references/shot-speech.md).

### Stream a character live

Before each broadcast, choose to go live when ready, preview, or cancel.
Before ingest, prepare the spoken greeting, the first topic segment and ten moving 3–5 second listening clips.
The producer uses the current line, recent exchanges and incoming chat to generate speech while the
encoder plays. Selected viewer replies take priority. Standby yields on the next frame and each
spoken segment plays through its last sample. Held standby shots are regenerated with the shared
framing, light and background. GenAI image-to-video generates each 720×1280 speaking clip with
its soundtrack. The host portrait pins the opening frame. An MSR subject reference pairs the
portrait with the character’s saved voice sample. The encoder plays the model’s audio. YouTube supports unlisted rooms and native chat.
See [Character LIVE](skills/live-character/SKILL.md) for configuration and recovery.
Select destinations with repeatable `--platform youtube` and `--platform tiktok` options.
TikTok accepts the server address and stream key issued by LIVE Center and reads viewer
questions from TikFinity Desktop or an authorized stdin feed. The local TikTok receipt
records encoder and chat evidence. Check public playback in the TikTok viewer.
Platform adapters implement [the live session contract](server/src/live-platform.ts) and
register in [the platform registry](server/src/live-platform-registry.ts). The shared runner
owns media preparation, encoding and the reply queue.

### Inspect existing content

`inspect-content` reviews existing characters, backgrounds, props, scenarios, individual shots
and whole-story flow without editing or generating. `storyboard_read` includes silent actions,
attributed speech, stable shot IDs and optional full context; `shotId` selects a shot with its
neighbours. Returned metadata and prior review records are explicitly unverified until read.

Creative quality guidance lives in [the shared automation guide](skills/_shared/automation-guidance.md).
CTA checks are removed. Missing review scores and creative metadata are advice;
invalid references, unusable media and actual spending authorization remain execution contracts.

### Clean video and optional subtitle tracks (2026-10-17)

Videos contain no burned-in subtitles, even when they contain speech. The builders ignore legacy burn-in switches and never select an old `*-sub.mp4` as the publishing master. Generated performance prompts prohibit caption/text overlays. Optional SRT files stay separate; when requested, YouTube uploads them as viewer-selectable caption tracks. A missing SRT is not a production defect. This user directive replaces earlier subtitle burn-in guidance.

## Host evaluation

`host_review` prepares local media or records timestamped observations from the LLM
running the plugin. No external evaluation model is called. Legacy `acting_review`,
`tts_review_acting` and `tts_review_final` prepare the same handoff;
`tts_generate_checked` generates one take without scoring or automatic retakes.
Sampled frames support composition only; playback and listening require actual host
capabilities. Unsupported checks stay unverified. See [the review contract](skills/_shared/host-review.md).

Motion graphics support six contextual design themes: report, product, learning, campaign, story and playful. Set the storyboard default with `THEME.motionGraphicTheme`; individual shots can override it. Set `shot.motionGraphic.style.theme.id` to `auto` (optionally with `context`) or a theme id. Storyboard updates store the resolved choice and reason; the renderer uses the same theme tokens for typography, spacing, color and timing. Palette-only boards retain their existing appearance.

Theme typography bundles Paperlogy, Black Han Sans, Gowun Batang, Dongle, Jua, Space Grotesk and Roboto Flex with OFL notices. Font coverage is checked against bundled cmap data; title fallbacks are recorded, and actual loaded font widths drive wrapping. See [motion design system](docs/design-system/MOTION.md) and [font research](docs/design-system/FONTS.md).

### Image execution and production diagnostics

`image_execute` returns text plus a versioned `structuredContent` object with
`status`, `outputPath`, `requestId`, `providerId`, `usage`, `output` metadata and
`readiness`. This covers completed execution, post-dispatch failures, cached results
and `image_status action:refresh` recovery. Preflight validation still uses the
normal tool error contract. Unknown usage is `null`, never an assumed zero charge.
A completed image has passed file and decoding checks; references and visual review
are separate checks, not a production-ready claim.

Explicit GenAI rejection or terminal failure releases the execution slot. Timeouts
and ambiguous gateway responses keep `submission_unknown` and block duplicate
submission. A completed provider response with a failed download releases the slot;
`refresh` retries the saved download without generating again. Unknown billing keeps
the budget reservation until `image_status action:reconcile` records actual spending.

`storyboard_read.readiness` reports project configuration, referenced character file
presence/decoding, reference findings and unreviewed visual quality separately.
The storyboard checker and shared-sheet export warn when a registered shared panel
exists but its cast member's storyboard reference is empty, naming the character,
slot, source file and field to fix. These are project-data diagnostics, not evidence
that the plugin created the project's incorrect code or settings.

## Production order and on-request reviews

Render the Blender animatic as soon as a scene has its directed shots. An
episode goes cast (`storyboard/cast.json`: each character's `identity.md` and, unless
`voiceOnly`, its face, front and back panels) → story (`storyboard_sequence` → `storyboard_scene` → `storyboard_shot`, the cliché decision with `story_cliche`) → each shot's characters and lines
(`shot_characters`, with each one's expression → `shot_dialogue`) → each scene's music decision (`story_music`) → icon attributes (`shot_icons`) → Blender storyboard animatic → props and
backgrounds → each shot's start image, and the end image a first_last shot needs
(`shot_image`, generate-cut-images) → each scene’s opening positions and emotion (`storyboard_scene.videoDirection`) → one request per scene
after the user's yes (`video_plan` → `video_approve` → `video_execute`, generate-cut-videos). On a shot-video board
(`STORY.shotVideoVersion`) each shot's opening positions are recorded with `shot_prompt` and one request renders one shot unless two H3 setups share a saved part.
`video_approve {auto:true}` records the user's approval of every shot.

[review-composition](skills/review-composition/SKILL.md) compares a shot and its incoming cut using local images, hashes, camera roles and landmark evidence.

Full-episode review-context, review-camera, review-cut-images and review-cut-videos
run only when the user asks, and accept an existing episode path; a review request never
authorizes paid regeneration or publishing. `production_workflow` is an optional progress
record. Spending limits, generation authorization and adapter input validation stay. See
[the production order](skills/_shared/production-workflow.md).

### Shot image input planning

Shots can separately author opening/ending frames and role-labelled extra references.
`visual.references[]` distinguishes still-production inputs from direct video conditioning;
`video_plan` maps supported inputs, reports dimensions/hashes and refuses unsupported
combinations or unreviewed assets. The offline board displays every planned image,
including intermediate keyframes. Workflow image inventories and reviews cover the full
set. Host handoffs report unverified mapping. See [shot image inputs](skills/storyboard/references/scenes-schema.md#shot-image-inputs).

### Model-bound GenAI gateway

Use `astra_genai_catalog` to discover image/speech/video aliases and LoRAs. Saved
`astra-genai-native` images, `astra-genai` speech and `astra-genai-desktop` video
use the new gateway contracts; existing DashScope/LTX v2 settings retain their
behavior. See [configuration and recovery](skills/_shared/astra-genai.md#model-bound-gateway-2026-10-25).


Storyboard authoring keeps continuous speech and readable exchanges together, then revisits
provisional shot boundaries after dialogue. `storyboard_read.videoTiming` compares each generated
shot's planned source coverage (body, source trim and outgoing edit handle) with its selected
adapter's duration grid and maximum. It follows episode settings and scoped overrides; unknown
limits remain explicit. `video_plan` rechecks the actual request, rejects over-limit or shorter
coverage and resolves unspecified lengths upward, including MSR via `requiredSeconds`.
These are planned timings; native speech and generated playback still need measurement.

`storyboard_read {level:"direction"}` returns the direction plan alone, as counts: each scene's
shots in order (size, angle, move, length), the longest runs of one size and of held shots,
held shots by size, lengths by size, the longest shots with their action counts, and sentences
standing as the same reason on several shots. Nothing in it is a target. A reason belongs to a
choice (2026-11-17): size, viewpoint and a camera move carry one; a hold, a plain cut, the
episode's own render route and a first or reference frame plan need none. `shot_icons` and
the direction read name the wide shots (els, ls, ws, fs) held without a reason and refuse none.

## Video plans and candidate review

The shared storyboard shows each saved video request beside its candidate footage:
authored and adapter prompts, temporal performance, image/voice mappings, changed inputs,
draft/final/revision lineage, recorded runtime endpoint, elapsed time and estimated or
settled cost. `video_status {episode}` reads that local overview; a request ID still
selects one receipt and its existing recovery path. `storyboard_read.videoProduction`
returns the same data. No status read starts generation.

Storyboard writers store attributes. On a video request, `video_plan` and the production speech preview read the latest camera and performance choices.
Native speech remains model-timed; attached speech supplies measured intervals.
References can declare English `preserve`/`avoid` arrays. Candidate labels and repair
suggestions do not change saved models, add approval gates or certify footage. Each
attempt uses a unique filename and the existing authorization; choose a take with the
existing attachment tool. See [video routing](skills/_shared/video-routing.md#plans-candidate-takes-and-local-review).


### TikTok publishing

TikTok publication follows **private upload → browser cover edit and verification
→ public visibility** on the same post. Use ego lite to save the cover, reopen it
and inspect the profile crop before making the post public. If that step is blocked,
keep the post private and report it. Inbox delivery and private Direct Post completion
are intermediate states. See [the workflow](skills/publish/references/tiktok-private-cover.md).

### TikTok setup

`/social-flow:setup-tiktok mochi-bo` connects the intended channel without publishing.
See [the setup skill](skills/setup-tiktok/SKILL.md) and [official API mapping](skills/setup-tiktok/references/api.md).

A story is written in the language the user names for the episode, else the saved
project `languages.speech`, else the channel's own language, else the language of the
request, and the board records it as `STORY.language`. Untimed lines are timed in English, Chinese, Japanese, Spanish,
French, German, Vietnamese and Korean (only the Korean rate is measured). Optional
`languages.subtitles` and `review` name the other languages. The shared review template reads `review-localization.json` and shows
a floating story/dialogue language selector while production keeps its source text.
See [review translations](skills/storyboard/references/review-localization.md).

### Scene video requests

Declare everyone who speaks in the story scene. Submit one scene with `video_plan {episode,sceneNo,requestId}`; a shot-video board adds `part`, the shot id. The planner chooses an operation from the saved model and the authored inputs.

Each generated shot needs a composition image before video planning. The scene opening can cover its first shot. For each later shot, attach `referenceImage` or a start image at the opening frame of its per-shot timeline. The selected operation determines which images the provider receives.

- Use an opening image for a picture with no visible dialogue. Keep off-screen-only speech and narration on the external soundtrack. On GenAI a silent cast member's look comes from the shot pictures `shot_image` draws from the sheet panels; the scene sends no picture of them and the plan names each one it leaves out (`scene_reference_omitted`). A shot's own call on a shot-video board references the cast that shot shows, its speaker first, within the same budget. On other engines declare visual references for silent cast members whose appearance must carry through.
- Use audio-to-video when a finished scene-length recording must drive the performance, regardless of how many people speak on it. Generate a fresh speaking take for a changed line. Post-render lip-sync of synthesized speech to existing footage is forbidden, including after a failed native take or a voice change.
- For authored dialogue in pinned character voices, bind each speaker's sample to their identity. A production GenAI scene references only its speakers, at most two, and at most two character pictures in total (2026-11-27): a natively voiced line needs its speaker's picture because the pinned voice rides on it. One speaker can use a face and a body panel; two use one face each. Props share the four subject slots, and the background and shot openings have their own inputs. Start a new part (`storyboard_scene` `parts`) at the shot that introduces a third speaker; the scene keeps its number. For a continuous run, check voice capacity before submission and report any unsupported turn without changing the cut plan.
- Seedance 2.0 reference accepts up to nine images and three audio clips in one request. Its opening image guides composition. Veo can generate dialogue when the board explicitly selects `videoDirection.dialogueVoice: "model_generated"`. Its Standard/Fast asset mode accepts up to three images of one subject. The planner reports any required input the selected operation cannot send before approval.

## Contributors

The people whose commits are in this repository. [Contributing](CONTRIBUTING.md) covers a first issue, the local checks and a pull request to `dev`.

<a href="https://github.com/ttalkkaklab/social-flow/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=ttalkkaklab/social-flow" alt="Contributors" />
</a>
