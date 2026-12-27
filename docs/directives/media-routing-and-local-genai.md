# Media Routing, Model Selection & Local GenAI Directives

> Canonical domain directives extracted from [CLAUDE.md](../../CLAUDE.md). Precedence: later-dated directive wins.

## Contents

- [Local GenAI routing (owner directive, 2026-11-07)](#local-genai-routing-owner-directive-2026-11-07)
- [Speech production (user directive, 2026-10-16)](#speech-production-user-directive-2026-10-16)
- [Silence around native lines (user directive, 2026-11-16)](#silence-around-native-lines-user-directive-2026-11-16)
- [MSR voice and LTX default (user directive, 2026-10-30; voice optional 2026-10-31)](#msr-voice-and-ltx-default-user-directive-2026-10-30-voice-optional-2026-10-31)
- [Voice-consistent video models only (user directive, 2026-10-31)](#voice-consistent-video-models-only-user-directive-2026-10-31)
- [Music spotting (user directive, 2026-11-14)](#music-spotting-user-directive-2026-11-14)
- [Authored scene prompts (user directive, 2026-11-24; bounded edits 2026-11-25)](#authored-scene-prompts-user-directive-2026-11-24-bounded-edits-2026-11-25)
- [Prompt ownership and the engine interface (user directive, 2026-11-25)](#prompt-ownership-and-the-engine-interface-user-directive-2026-11-25)
- [GenAI through the common generation API (user directive, 2026-11-25)](#genai-through-the-common-generation-api-user-directive-2026-11-25)
- [Per-model guidance at planning (user directive, 2026-11-25)](#per-model-guidance-at-planning-user-directive-2026-11-25)
- [English video prompts (user directive, 2026-10-31)](#english-video-prompts-user-directive-2026-10-31)
- [LTX character references (user directive, 2026-11-21)](#ltx-character-references-user-directive-2026-11-21)
- [People in the frame (user directive, 2026-11-17)](#people-in-the-frame-user-directive-2026-11-17)
- [Complete project setup (user directive, 2026-10-16)](#complete-project-setup-user-directive-2026-10-16)
- [Directory model selection (user directive, 2026-10-16)](#directory-model-selection-user-directive-2026-10-16)
- [Per-cut video models (user directive, 2026-09-13)](#per-cut-video-models-user-directive-2026-09-13)

## Local GenAI routing (owner directive, 2026-11-07)

2026-11-24: the GenAI gateway no longer binds MLX servers (`mlx-serve`,
`mlx-audio`). A local gateway on that version cannot serve `qwen-image-fast` or
the MLX `voxcpm2` binding described below. MLX images go through the direct
`mlx` lane (`mlx_image_generate` / `mlx_image_edit`); `voxcpm2` speech is served
by the production gateway, whose voices must be registered there first.

`/Volumes/data/story/insight` uses local GenAI (`http://127.0.0.1:18081`) for
`astra-genai-native` / `qwen-image-fast`, implemented by MLX Serve's
`qwen-image-2.1-turbo`. Before generation, confirm the MCP process receives
`ASTRA_GENAI_IMAGE_URL` and `ASTRA_GENAI_IMAGE_API_KEY`, and inspect
`astra_genai_catalog kind:image`. Shell variables alone do not verify a running
MCP connection. Speech has separate `ASTRA_GENAI_SPEECH_*` variables; preserve
the remote video route. Do not print or save credential values.
Codex's STDIO server also needs the six GenAI variable names in
`mcp_servers.social-flow.env_vars` (base, image and speech URL/key pairs).
Forward names without writing their values; verify a fresh connection with that
whitelist. A running server keeps its original environment until it reconnects.

An unexpected remote `baseUrl`, empty catalog or `Model capability is disabled`
requires checking the last successful receipt and restoring the local connection
before suggesting a model change. Inspect uncertain calls before retrying. When
needed, invoke this plugin's own MCP server with the correct inherited environment;
do not bypass its tools, reservations or receipts. Confirm recovery with a requested
image and its local receipt. See AGENTS.md's local GenAI connection directive.

## Speech production (user directive, 2026-10-16)

Generate speech without automatic listening/scoring/STT or human approval gates. Record
`not_reviewed`, never a fabricated pass. Keep file, speaker, voice settings and timing
provenance so the user can request targeted corrections later through `edit-speech` and
`speech_manage`. This supersedes previous speech-quality and final-listening gates, including
voice-lock ASR. Follow `skills/produce/references/shot-speech.md`. Narrator and character
lines use explicit speakers; video models are replaceable adapters with declared capabilities.

## Silence around native lines (user directive, 2026-11-16)

MSR clips kept opening and closing on a silent character: on 299 measured clips half of each
clip was silence around its line. A natively voiced clip plays exactly the requested length
and the model fills what the line does not need with silent acting. So the length follows the
line: `storyboard_read` times an untimed line from its syllables in the board's language and reports
`performanceTiming.storedExcessSeconds`, and `video_plan` returns `speechFit` with a warning
and the shortest covering request when a request runs more than half a second over. A pause
the story needs is written into the performance (a timed action, `leadInSeconds`,
`tailOutSeconds`). For clips already made, `speech_manage attach_video` returns where the
line sits (`soundtrack`) with a suggested `edit.in`/`edit.out`, and a card that plays its
clip soundtrack trims picture and sound together with those fields; assembly prints a warning
for a second or more of silence before a line. Each of these reports; none refuses, and no
trim is applied without the author. Attaching other footage removes the old trim. Filmed sync
footage keeps `in=0`. See `skills/produce/references/cinematic-edit.md`.

## MSR voice and LTX default (user directive, 2026-10-30; voice optional 2026-10-31)

For MSR, identify the speaking character in the inspected opening image. Keep dialogue in
`shot_dialogue` and action in `shot_prompt`. Recompile saved action with current icons
at video planning time and report each setting's delivery route. Experimental success
is not a guarantee of model adherence, voice identity or subtitle absence.

MSR renders a cut from subject and background images; any dialogue is written in the
prompt, and MSR's own speech-and-effects soundtrack is the cut's audio. A speaker's pinned
voice sample is optional: when the speaker is subject 1 or 2 and the gateway accepts
samples, the sample rides on that subject image; otherwise the prompt voices the speaker
and the plan records a warning. There is no external TTS lane for MSR,
so its lines get no per-line TTS: `speech_manage` plans and binds an MSR shot as `native`
(line revisions, no line audio) and an edited line marks the clip stale (2026-10-31).
A silent cut can use img2video. Following the current episode speech directive, supply inner thoughts with their exact words and private delivery on the generated video take and set the separate speech engine to `none`. Shot references follow the [current selection rules](storyboard-and-shot-video.md#shot-character-references-user-directive-2026-12-23).
MSR uses the shot's start image as the background and shares its four subject slots with clothing and props. Voice samples use the first two subjects. For a declared MSR cast, storyboard writes and video planning rebuild
the character references from the cast's shared panels.json in that same order. Missing
faces cannot fall back to a body-only picture or an old transport alias; planning reports
the missing panel. Storyboard writes also synchronize the displayed face/front/back links.
Pinned samples follow the registered panel owner even when an old voiceReference names
transport copies. On boards without a declared cast, legacy explicit image ownership stays.
`video_plan` counts MSR subject images separately from the optional background and temporal pins. `video_plan` names the panels that show one character and lays the
prompt out as the model card does: reference descriptions first, then the action, then
`Audio N (Image M): "…"` lines.

## Voice-consistent video models only (user directive, 2026-10-31)

Google Cloud Veo 3.1 is supported for non-speaking pictures and external voiceover (2026-11-21). LTX keeps its existing image, reference and supplied-audio routes. New providers declare operation and voice capabilities. Gemini Developer API Veo previews, the legacy `omni` engine and Seedance 1.x remain retired. The new `gemini-omni` adapter for Omni 1.2 Flash (2026-12-13) requires an explicit selection and has no voice input. Use [Gemini routing](../../skills/_shared/video-routing.md#gemini-omni-12-flash) only where direct Google requests are allowed. Every adapter in `server/src/video-registry.ts` declares a voice
lane, listed by `video_catalog` — `reference` (a pinned per-character voice sample),
`conditional_reference` (the sample rides on a subject picture), `supplied` (a finished
speech track drives the clip) or `none`. `video_plan` refuses `voice_lane_required` when a `none`
adapter would speak, except when the adapter supports generated speech and the scene explicitly permits it.
Omni voices all lines in the video, including narration and thoughts. A saved or override selection
naming a retired engine reads `migration_required` in settings and fails `video_plan` with
`video_engine_unsupported`. Their existing clips stay reusable through `visual.reuse`; never
regenerate solely to migrate. MSR keeps the contract above. Seedance binds each speaker's
image and sample in the prompt (`@Image N`/`@Audio N` on 2.5, `Image N`/`Audio N` on 2.0) and
uses a reviewed private portrait asset for a visible photoreal sheet face. Keep the saved model and casting. Follow the [Seedance character contract](../../skills/_shared/video-routing.md) before approval.

## Music spotting (user directive, 2026-11-14)

Three episodes got their music at assembly, from files made for other episodes, and the
user placed each cue by hand. So every scene on a story-first board gets a music decision
once its lines are written. Record the reason with `story_music`. For new H3 takes use native speech and scene sound. Use the latest Google Lyria for new score, attach the selected WAV and retain its interaction ID. Historical native-score takes and their saved settings remain readable. A scene nobody decided reads `undecided`;
`$timeline: []` without decisions is not a choice of silence. A `prompt` cue is generated
for its episode after the user authorizes the spend, never filled with another episode's
file, and the sound compiler reports a cue file with no `music_execute` receipt in the
episode. The user's music feedback is saved as dated notes in `production.musicDirection`
and shown at every spotting. A span can start later in its file (`sourceStartSeconds`), and
a span resting more than `maximumSeparationLu` (20) under the speech is reported. An open decision or a quiet cue is advisory. Assembly rejects contradictory playback
or a recording explicitly owned by a different cue. Unknown cues, discontinuous scene
groups and out-of-range source offsets are invalid. The
receipt check reads cues the board names, so a channel bed copied in as the legacy `bgm.wav`
is outside it. See `skills/storyboard/SKILL.md` §3.

### Scene music decisions (owner directive, 2026-12-06)

Start with the dry scene. Spot only the changes in perspective or feeling that benefit
from music. Leave room for speech and location sound.
An undecided story-first scene stays dry during production until spotted. A separate
score or explicit dry decision rules out a scored H3 take. Bind the auditioned recording
and place each beat against the observed action or spoken line. Compare music on/off in
the same accepted picture and carry the resolved intervals into delivery evidence.
Treat feedback about this cut as episode-specific unless the user extends it.

### Cue roles reach the brief (user directive, 2026-12-09)

The cue roles were labels: across the live boards no scene planned an audience cue, the
latest episodes left every scene's music undecided, and each ACE brief was typed by hand.
The director spots the sound: each scene's music decision, each new cue's `identity.roles`
and the audience cues are part of the directed board. `music_plan` with a cue's name as
`assetId` composes the music brief from the cue's `direction` and what its roles need (the order
is the 2026-12-24 one below); `story_music` shows that brief as `aceBrief`. An ostinato is ordered as one repeating figure. A
stinger is planned as an audience effect, which holds it unplaced until its action is
measured. A cue that has its recording comes back with it, so a
leitmotif returns from the same bars, and one that plays once is reported
(`leitmotif_once`). The review page shows the roles on each cue. These report; none
refuses. Score stays out of the video prompt and comes from Google Lyria.

2026-12-10, from a test on EP03: a `story_music` write returns what each span plays over
(`plays`: its shots, the spoken lines under the music and the bars it asks for), to read against
the reason. A return that plays other bars than the cue's opening names them in the spot's
`section` before the recording exists; the brief lists them and the page shows them.
`music_plan` with an audience effect's `sfx` name returns the description its plan recorded.
`storyboard_apply` `scenes:[{no, audienceSound}]` records that decision alone on a directed
scene. On the review page a part the scene's span does not reach says where the music plays,
and the outro shows no sound decision. A span with a trigger on whole shots is `planned`: the
result, the page and the sound compile say so until its entrance and release are measured on
the take, and `plays` shows the shots it opens and closes on with their sound and its fades.
A brief with letters outside English reports `music_brief_language`. The spotting report
identifies the Google Lyria route. Verify the current model against the account before submitting.
[loop 050](https://github.com/ttalkkaklab/social-flow/blob/7b274f7a8ab181293ea4ac8e270985a04a6fed5b/docs/loops/050-sound-spotting-read-back/loop.md).

### New music (user directive, 2026-12-27)

Use the latest Google Lyria for new songs, instrumentals, scores and musical effects.
Check Google's current music guide and the account, then save the verified model.
For older episode snapshots, record the change as an episode override. Reuse existing
recordings and keep intentional silence. If the latest model is unavailable, leave the
cue pending and report why. Follow [music routing](../../skills/_shared/music-routing.md)
for the reviewed plan, budget, original WAV and interaction ID.

### Music that fits the episode, timed on the joined film (user directive, 2026-12-24)

The user asked for music that fits each episode instead of the same kind every time, and for a
song with words where a cue needs one. A review of the join stage the same day found why scores
came out alike or stayed out: every brief opened with the same stock sentence for its role and
ended on "no voices", a passage the music was meant to carry was rendered at bed level, and
cues were planned on card lengths the takes no longer had (EP02: 213.6 s planned, 231.2 s joined).

- **The cue's own sound opens the brief.** `direction.style` names the idiom, taken from this
  episode's place, period and genre. Instruments, tempo, mood and shape follow, then what each
  role needs. The brief asks for a clear vocal range only when a span of the cue covers a spoken line.
- **`feature` is a fifth role**: music in front over a passage without lines. A `feature` or
  sung span that covers no spoken line is rendered `BGM_FRONT_SEP` (3) LU under the mix
  reference instead of `BGM_SEP` (10). Where the same cue returns under a line it is a bed again.
- **A cue may be sung** when the story needs words: `lyrics` on the cue, in the language they are
  sung in, and `direction.vocal` for the singer. `music_plan` returns the lyrics beside the brief
  with `instrumental: false`; the words never enter the brief. The song comes from the score or
  from a source in the scene, not from a mouth on screen. Most cues stay instrumental.
- **The report shows what came before.** `story_music` lists the cues of the channel's latest
  scored episodes (`earlier`) and the stretches without lines that no undecided scene has spotted
  (`withoutLines`). A `style` or `instruments` carried over word for word from an earlier episode
  is reported (`music_direction_repeats`), and so is a sung cue over spoken lines (`song_over_lines`).
- **The joined film is the clock.** Once the takes are joined, `music_plan` and `story_music` take
  the watched film's receipt as `film`. The seconds in the brief, `lengths.minimumSeconds`, the
  anchors and the audition clock then come from that cut. An audition remembers its cut, and on
  another cut the report asks for a new listen (`audition_other_cut`). Before the join both tools
  read the card lengths and say so.
- **Ducking follows the lines.** The join writes `joined/key.wav`, the sound of the shots that
  have a spoken line, and under `JOINED` the builder ducks the music from it. A loud shot nobody
  speaks in keeps its music. `DUCK_KEY=whole` keys from all of the film's sound, as before.
- **A dry film says so.** A board whose every scene is decided dry builds with a note, not a warning.

Dry first (2026-12-06) stands: these make a chosen cue fit and do not ask for more music. They
report. `music_plan` blocks only a request it cannot time against the named film
(`film_refused`, `anchor_outside_film`, `seconds_short`).

## Authored scene prompts (user directive, 2026-11-24; bounded edits 2026-11-25)

The planner composed every scene prompt from the shot cards, so the session could not adjust
its wording for a model. Every scene plan returns
`promptTemplate`, the submitted prompt with each reference number turned into a name, and
`story_scene.videoDirection.prompt` holds the edited copy; on a shot-video board the prompt belongs to the shot and `prompt_write` saves it with the shot id as `part`, under the same rules (2026-12-11). Use named references: `{castId.<role>}`,
`{castId.image}` for a single picture, `{castId.voice}`, `{referenceId.image}`,
`{shotId.image}` and the other names the plan lists in `promptSlots`. The planner fills in the
numbers of the request it submits. Compile the attributes on the scene, shots and performance beats when video is requested. A stored production prompt in `videoDirection.prompt` supplies the exact wording when present, on every route including gateway H3 (2026-12-06). H3 receives it as written; the plan appends only the text-free and background-music sentences it lacks, refuses a stored prompt that drops an approved line (`scene_dialogue_mismatch`), and warns when a picture is never named (`h3_picture_unnamed`) or a planned camera move is missing or contradicted (`h3_camera_missing`, `h3_camera_contradicted`). Separate prompts require separate storyboard scenes or parts. Archived model drafts remain readable.

The edit is bounded where a scene has a cast or natively voiced dialogue. The planner's own
sentences may be removed or reordered, and a new sentence must be one of the supported camera,
blocking or media cues. A reworded sentence or free prose is refused
(`scene_direction_unverified`); that wording goes on the scene or shot card and the prompt is
composed again. The approved lines stay word for word, in order, each introduced by its
speaker (`scene_dialogue_mismatch`, `scene_dialogue_speaker`). A scene with neither takes free
wording. Also refused: a name with no submitted reference or another brace
(`placeholder_unresolved`), a shot image sent as a timed frame (`placeholder_unlabeled`), a
typed number that names no input (`reference_unknown`), a prompt over the model's limit, an
empty prompt and an
adapter's own rule for its prompt (`prompt_refused`). `promptIssues` reports a typed number
that names an input (`label_literal`, refused under `wholeScene` and in a saved draft), a
submitted reference the prompt never names, the text-free or silent-picture sentence the
planner's own prompt carries and the author's leaves out, and white space an adapter trims
(`prompt_whitespace_normalized`). Camera direction is not read from an authored prompt for the
plan's direction record. Cast, shots and lines stay on the board as the evidence for lengths,
limits and attachment. See
[scene prompt design](https://github.com/ttalkkaklab/social-flow/blob/7b274f7a8ab181293ea4ac8e270985a04a6fed5b/docs/research/2026-11-24-video-model-prompting/scene-prompt-design.md).

## Prompt ownership and the engine interface (user directive, 2026-11-25)

A video model takes one prompt for each call, so the prompt belongs to what one call renders, a
scene or part, or a shot on a shot-video board (2026-12-11), where the session can read and adjust it, and no request this plugin builds asks the GenAI gateway to
write one for a single call. The gateway wrote it on two paths: `shots[]` text on the GenAI
text and image adapters, and the gateway's per-shot scene route with its rendering modes. The
adapters refuse `shots`, and the per-shot route is gone (see the next section). A scene is
planned for one model call: the planner writes its one prompt, the plan returns it as
`promptTemplate`. Save its edits on the storyboard scene under the bounded-edit rules above.
On the GenAI engine the request carries those names and the gateway numbers them; other
engines' adapters keep their own wire dialect. The model paces the cuts on the GenAI scene
mode (`scene_cut_timing_model_paced`), and on the other routes the plan names each later shot
whose composition image the operation cannot send (`shot_reference_omitted`). A plan saved
under a retired rendering mode reads `video_plan_stale` at approval and execution, before any
upload; `video_status` still collects a job it had submitted.

Desktop's default provenance, `typed`, lets the app's enhancement settings rewrite a prompt.
The gateway Desktop adapters send `promptProvenance:"enhanced"` for a written prompt unless
the call names `typed`. The GenAI image adapter sends `promptExtend` false unless the call
sets it.

`video_catalog`, `image_catalog` and `music_catalog` list every adapter when called with no
argument. With an `engine`, and an `operation` or for music a `model`, they return the
matching adapters (`ltx-desktop-local` alone still answers with the app's live catalog) with their parameters as JSON Schema read from each adapter's own zod
schema: `parameters.common` holds the names that mean the same across that media type, such as
the prompt, model, seed and output path, and `parameters.options` the adapter's own. `video_plan`, `image_plan` and `music_plan` take
`engine` and `model` as a check on the saved selection. A mismatch is refused
(`model_selection_mismatch`, `image_selection_mismatch`, `music_selection_mismatch`) and a
plan never switches the selection. The video catalog reads timed images and pinned voices
from each registry entry.

That the kept routes add no words is read from the gateway's source, and no render compared
a plugin-written prompt with a gateway-written one. Record and evidence:
[loop 036](https://github.com/ttalkkaklab/social-flow/blob/7b274f7a8ab181293ea4ac8e270985a04a6fed5b/docs/loops/036-prompt-ownership/loop.md).

## GenAI through the common generation API (user directive, 2026-11-25)

Every GenAI video request goes through the gateway's common generation API: `POST
/v1/generations`, `POST /v1/generations/validate` for a scene, `GET /v1/generations/{id}` and
`GET /v1/models`. No plugin code calls the gateway's per-model LTX and MSR routes or their
capability routes any more, and the per-shot rendering mode and its shot bindings are gone
with the per-shot route. The GenAI engine has the shape of the others: the planner's scene
request, a registry adapter with its own schema, and one wire module (`astra-genai-video.ts`).

A storyboard scene on the GenAI engine is one `mode:"scene"` request (`astra_genai_scene`). The
planner composes the scene as one LTX MSR render and names each reference after the cast member
and picture it shows (`{hero.face}`, `{hero.voice}`, `{opening.image}`); the gateway numbers the
names, voiced cast first, and adds no sentence. Each shot carries its frame count and the
picture it opens on. The opening is reproduced, a later picture only guides, and the model
paces the cuts. `video_plan` uploads the files and runs `/v1/generations/validate`: a scene the
gateway numbers, times or cuts differently from the plan is refused, and the compilation is
shown beside the plan as `sceneValidation`. Execution validates once more, keeps the exact body
beside the receipt and posts it under an `X-Request-Id` derived from it, so `video_status`
recovers a lost response by replaying that body within 23 hours, which returns the first job.
The clip renders on the next 8k+1 frame count and is cut back to the storyboard's frames.

Storyboard generation uses scene mode. An explicit gateway H3 `videoDirection.sourceVideoPath` selects a video edit of that MP4. A motion guide alone keeps the selected operation. A scene without a cast picture also sends its opening as
an `object` reference. A scene saved on `ltx-2.5-22b-dev`, a scene with a supplied soundtrack
and a line pinned to a frame are refused at planning (`scene_mode_model_unsupported`,
`scene_mode_audio_unsupported`, `scene_inputs_unsupported`), and one GenAI scene binds at most
two pinned voices across all its cuts. The production GPU budget (2026-11-26) allows two
referenced people and two character images per scene, and reserves these slots for speakers first. H3 and staged LTX action scenes can use a free slot for a declared silent cast member. The shot pictures carry other visible people. The planner uses a face
and body panel for one speaker or one face each for two. Storyboard writes keep the shots together
and report `scene_cast_exceeded` when the scene needs a third speaker; that scene is generated in
parts (2026-12-03), with shot order and dialogue kept and each part's opening inspected. On a shot-video board the
report names the shot whose own lines need a third voice (2026-12-25), and the shot is split where the speaker changes.
An ending or timed picture inside a
shot, and a panel a shot named that the scene cast leaves out, are not sent and the plan names
each (`scene_picture_omitted`, `scene_reference_omitted`) (user's choice, 2026-11-25). The gateway
caps the numbered scene prompt (2,000 characters on `ltx-2.5-22b-distilled`); a longer one is
composed again with fewer optional words, in order: repeated sentences and the long panel sentence,
design notes, timed acting beats and delivery cues, expressions, then per-shot sound, blocking,
closing states, axis and continuity. Size, angle, camera move, action and lines stay, the plan
names what went (`scene_prompt_fitted`), and a scene still over at the last step is refused before
any upload (`scene_prompt_too_long`) (user's choice, 2026-11-25). The direct tools and
the live character use the common modes `text2video`, `image2video`, `audio2video` and `msr`;
the gateway refuses at submission what its backend does not take. Clips the retired per-shot
route made keep their receipts and are still verified and assembled, each card counted as its
own render. The LTX Desktop engine (`/v1/ltx/desktop/*`) is outside this change. Record and
evidence: [loop 038](https://github.com/ttalkkaklab/social-flow/blob/7b274f7a8ab181293ea4ac8e270985a04a6fed5b/docs/loops/038-genai-common-api/loop.md).

## Per-model guidance at planning (user directive, 2026-11-25)

A vendor's guide recommends less than its API accepts, and the planner checked only the hard
limits. Every plan now carries `promptGuidance`: the writing sentence for the selected model,
the path of its model family's page under `skills/generate-cut-videos/references/` (MiniMax
H3 and FastH3, LTX-2.5 with MSR, Seedance 2.0 and 2.5) and an `advice` entry for each count
outside the range the vendor recommends. Seedance 2.0: more than four reference people or
five reference files. Seedance 2.5: more than eight picture subjects, more than five voice
subjects, or a voice sample outside 5 to 10 seconds. FastH3: more than 345 frames, where the
adapter takes 362 and the model's reference pipeline ends at 15 seconds. Each of these
reports; none refuses, and advice sits outside the manifest an approval signs, so it changes
no plan id. `video_catalog` names the page on each row as `promptReference`.

A Seedance scene of two or more shots introduces each as `Shot N:` on both series: the
2.0 guide recommends shot identifiers and calls precise timing unstable. Those plans get new ids.
An authored prompt may keep, drop or renumber the label, and a draft with the earlier
"Then cut directly." between shots still plans. MiniMax's six-section H3 prompt format was
compared with the planner's own on the local FastH3 build before any compiler change: on one
scene with two seeds each, the six-section form spoke both lines exactly twice and the planner's
once, short of the rule set before the takes, so the planner's form stays. The ranges are the vendors' statements and no Seedance or hosted H3
render was made. Record and evidence:
[loop 037](https://github.com/ttalkkaklab/social-flow/blob/7b274f7a8ab181293ea4ac8e270985a04a6fed5b/docs/loops/037-model-prompt-guidance/loop.md).

## English video prompts (user directive, 2026-10-31)

Every video prompt is English on every adapter, Seedance 2.5 included. Only dialogue uses the
video's language, inside quotation marks. `video_plan` and the Seedance adapter refuse
non-Latin letters outside quotes (`video_prompt_language`). Assembled prompts name a cast member
with a non-Latin name by character id and report a non-English voice description for translation;
`speech_manage` warns when its scene videoPrompt carries authored text in another language.

## LTX character references (user directive, 2026-11-21)

The standalone MSR and distilled I2V adapters have four subject slots. Episode scenes use the two-speaker, two-picture production budget above. Each face or outfit image uses one subject slot. List unreferenced cast members in `visual.bystanders` and unnamed people in `visual.extras`.
Choosing LTX at project setup saves `{engine:"astra-genai", operation:"reference"}`
with `resolution:"1024x576"` for 16:9 (`576x1024` for 9:16), and `video_plan` plans each
scene as one GenAI scene-mode request. GenAI submissions wait up to 15 minutes for the
gateway's acknowledgement. See `skills/_shared/astra-genai.md`.

## People in the frame (user directive, 2026-11-17)

An episode came out as fifty waist-up pictures of whoever was speaking: its shots were cut one
per line, so none showed the place, the work a character does or the person a line lands on.
Who speaks does not decide who is seen. `shot_characters` takes
`bystanders` — cast members seen without an on-screen line — and `extras`, unnamed people
described in English. `visual.character` lists the people the shot shows; a GenAI scene's video call references only those with a voiced line, and on a shot-video board a shot's own call also references the silent cast that shot shows, within the model's limit (2026-12-11). A shot has no hard cap on visible cast count; speaking and reference slots remain limited by the selected video model (2026-12-25). `shot_image` draws a bystander from their face and front
panels and extras from the words; the video call references no extras, and a bystander only where
the scene declares a reference picture for them on a route that takes a silent face (gateway H3, a
staged action scene or a shot's own call), since the start image
carries them, and the video planner carries them into the requested scene. A bystander with an on-screen line is
refused (`shot_bystander_speaks`). Whether a clip holds a bystander's look from the start image
alone is not measured yet.

Every board write prints the board first as counts: people in frame, shots with and without a
line, sizes, the widest shot of each scene, one person framed where a scene has several, and a
reason sentence repeated across shots. A note shared by several shots prints once. These are
counts, never targets or gates. See `skills/storyboard/SKILL.md` §3 and `dialogue-coverage.md`.

## Complete project setup (user directive, 2026-10-16)

For every storyboard or video request, establish the user's selected project directory first.
Ask and wait if it is unclear. Record a new or moved directory with `project_manage select`.
Require that directory's `project_manage status` to return `ready` before authoring or
production, including resumed work. Fill missing choices once and preserve existing episode snapshots.
Use `skills/project-init/SKILL.md` for workspace initialization. Save SNS targets
and connection records, genre, models, visual style, video ratio and format in
`.social-flow/models.json`. Reuse these defaults for new episodes without repeated
preference questions; snapshot the full configuration per episode. Existing boards
and explicit episode overrides keep their choices. This supersedes older repeated
style/ratio prompts. Store credential references only; tokens stay in the external
SNS directory. Pending SNS setup does not prevent local production. Defaults and
budget ceilings do not authorize generation spending or publication.

## Directory model selection (user directive, 2026-10-16)

**Images containing text (owner directive, 2026-10-18):** Every newly generated or
edited image that must display or preserve readable text uses **GPT Image 2**
(`gpt-image-2`). This includes Hangul and other languages, signs, labels, packaging,
lettered clothing, wordmarks, posters and reference-product edits. This standing
asset-specific choice overrides saved image defaults and host-first routing. A host
tool qualifies only when its actual model is verifiably GPT Image 2; an unspecified
host-managed model does not. Otherwise use the plugin's GPT Image adapter with the
exact model ID. If unavailable, report the blocker; do not substitute Z-Image,
another GPT Image version or another model. Apply the scoped override before planning
and quoting, retain existing spending authorization, and inspect the resulting text.
Do not regenerate existing assets solely to migrate models. Code-rendered typography
is not a generated-image model call. See [image routing](../../skills/_shared/image-routing.md).

**Directory model selection (user directive, 2026-11-21) supersedes automatic routing.**
Once the working directory is known, follow `skills/_shared/model-settings.md`: ask
for the video type first (drama, comedy, documentary, explainer and the researched
catalog's other options), then the video model and its credentials. Next save
`models.music:{engine:"lyria",model:"lyria-4"}` for new BGM and audience-only drones, risers and stingers, or
`models.music:{engine:"none"}` for existing music or no score.
Then ask for the image model and credentials and save `models.speech:{engine:"none"}`
for native episode speech. Save all choices
in `.social-flow/models.json`, and use
those settings for subsequent episodes until the user explicitly requests a change.
Host-first is an initial recommendation, not a reason to replace a saved choice.
Snapshot settings per episode; preserve existing approved work and explicit voice
exceptions. Do not repeat model questions or silently switch engines after failures.
The type guides speech: narrator-only explainers are valid; drama normally shows
characters physically speaking, with off-screen dialogue reserved for a purpose.
Keep narrator roles, inner thoughts and messages explicit. Existing settings missing
only the type ask only that choice for a new episode; existing episode resumes retain
their original snapshot. The type is independent of the visual style and output format.
Initial setup is an explicit preference step, including on interactive autoproduce;
unattended callers without complete settings report `project_setup_required` with the missing
fields and defer authoring (status codes: `skills/_shared/model-settings.md`).

At first image setup, recommend ASTRA GenAI (`engine:"astra-genai", model:"z-image-turbo"`)
(owner directive, 2026-10-18), not local mflux. Configure `ASTRA_GENAI_API_KEY` if missing;
local generation and host image tools are explicit alternatives. Text-bearing images still
require GPT Image 2. At first video setup, a supported host video tool is recommended;
once saved, the saved choice governs every generated still, slide art, clip, candidate logo,
intro keyframe and growth-post image — channel assets follow `.social-flow/models.json` like
episodes. The storyboard records the saved providers in `window.PRODUCTION.imageProvider`
(`host` | `api`; ASTRA GenAI images are `api`) and `videoProvider` (`host` | `astra` | `api`); the fallback from a failed host call is asked for,
never silent. Host output is logged as `image.host` / `video.host` at $0 with the allowance
noted. Contracts: `skills/produce/references/still-generation.md` §1 and
`skills/produce/references/video-model-selection.md`.

## Per-cut video models (user directive, 2026-09-13)

Cuts inherit the saved video model and resolution: `PRODUCTION.videoModel` comes from
`.social-flow/models.json` through the episode handoff (`selection.kind:'standing'`). A per-cut
change is an explicit user exception recorded in `PRODUCTION.modelSettings.overrides`;
`model:'mixed'` describes such a plan. Keep preview movies local. Keep real API input
constraints, cost quotes and approved budgets. `modelReason` is optional.
