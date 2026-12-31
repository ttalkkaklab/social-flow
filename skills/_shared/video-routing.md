# Video routing contract

Read [continuous shots](../storyboard/references/scenes-schema.md#continuous-shots) for `shotVideoVersion: 2`. For gateway H3, [paired camera setups](../generate-cut-videos/SKILL.md#paired-camera-setups) share one request. Plan each applied pair with its group key as `part`. For every unpaired run use its shot ID. Use the shot's own opening, action, ordered poses and result. Check `requiredPictures` and their actual prompt bindings before approval. Keep any sub-14-second or exactly 14-second continuous run together. Only older boards without the shot marker use shared scene or part prompts below.
Declare everyone who speaks in the story scene. Submit one scene with `video_plan {episode,sceneNo,requestId}`. The planner chooses an operation from the saved model and the authored inputs.

For unpaired shots on a shot-video board (`STORY.shotVideoVersion`) the shot is the generation unit: the scene carries no prompt, parts, pacing, opening picture, opening positions, `referenceContinuity` or camera rows, and each shot states its camera work, length, three states and pictures, may keep a prompt of its own, and is planned as its own call. Plan it with `video_plan {episode,sceneNo,part:<shot id>,requestId}`. This page describes a board that plans one call per scene or part; see [Shot video](../storyboard/references/scenes-schema.md#shot-video-storyshotvideoversion-1) for what moves to the shot.

A scene is planned for one model call. Store the complete text in `videoDirection.prompt`. Keep every shot in its authored scene, including in production copies and retakes. Changing scene boundaries requires an explicit editorial request. The planner returns the named template and the actual request text. On the GenAI engine the scene is one `mode:"scene"` request to the gateway's common API (`astra_genai_scene`, user directive 2026-11-25): the request carries the prompt with its `{cast.role}` names, the gateway numbers them and adds no sentence, and each shot carries its own composition picture. H3 treats these pictures as untimed guides. `video_plan` uploads the files and compiles the scene with `POST /v1/generations/validate`; a scene the gateway numbers, times or cuts differently from the plan is refused. The model paces the cuts. On the other routes a later shot's composition image the operation cannot send is named (`shot_reference_omitted`).

GenAI scene mode takes no supplied soundtrack and no line pinned to a frame, and supports the scene models advertised by the gateway; such a scene is refused at planning (`scene_mode_audio_unsupported`, `scene_inputs_unsupported`, `scene_mode_model_unsupported`). An ending or timed picture inside a shot is not sent, and the plan names it (`scene_picture_omitted`). A production scene assigns two character pictures to speakers first and then to visible leads. The opening picture carries everyone else. An over-budget board reports the shot, cast and proposed cuts (`scene_cast_exceeded`). Keep the authored scene and generate it in parts (`story_scene` `parts`); `storyboard_apply` `splitReferenceScenes` writes those parts at each change of speaker pair, and the scene keeps its number. A picture of a silent person or a panel omitted from the scene cast is named (`scene_reference_omitted`). A scene prompt over the model's cap after numbering (2,000 characters on `ltx-2.5-22b-distilled`) is composed again with fewer optional words, the plan names what went (`scene_prompt_fitted`), and one still over at the last step is refused before any upload (`scene_prompt_too_long`). One GenAI scene binds at most two pinned voices across its cuts. A scene without a cast picture sends its opening as an `object` reference as well. The clip renders on the next 8k+1 frame count and is cut back to the storyboard's frames. Execution posts the exact validated body under an `X-Request-Id` derived from it and keeps it beside the receipt, so `video_status` with `action:"refresh"` recovers a lost response by replaying that request, which returns the first job. A plan saved under a retired rendering mode reads `video_plan_stale`.

A plan call may name `engine` and `model`. They are checked against the saved selection and never change it (`model_selection_mismatch`).

Each generated shot needs a composition image before video planning. The scene opening can cover its first shot. For each later shot, attach `referenceImage` or a start image at the opening frame of its per-shot timeline. The selected operation determines which images the provider receives.

- Use an opening image for a picture with no visible dialogue. Include off-screen speech, narration and inner thoughts in the native soundtrack with the exact words, delivery and voice reference. Gateway H3 and staged LTX action scenes can give a named silent lead a free character picture slot. Compose any remaining people into the shot images. The plan reports omitted references. On other engines declare visual references for silent cast members whose appearance must carry through.
- Use audio-to-video when a finished scene-length recording must drive the performance, regardless of how many people speak on it. Generate a fresh speaking take for a changed line. Post-render lip-sync of synthesized speech to existing footage is forbidden, including after a failed native take or a voice change.
- For authored dialogue in pinned character voices, bind each speaker's sample to their identity. A production GenAI scene reserves its two character pictures for speakers first. H3 and staged LTX action scenes can use free slots for declared silent leads. A natively voiced line needs its speaker's picture because the pinned voice rides on it. Send one sheet for each selected person according to the shot. Props share the four subject slots, and the background and shot openings have their own inputs. For a continuous run, check voice capacity before submission and report any unsupported turn without changing the cut plan. Report the affected scene and speakers before submission if the model cannot carry them together. Preserve its shot order and scene number.
- Seedance 2.0 reference accepts up to nine images and three audio clips in one request; 2.5 takes 30 and 10, 2.5 Flash 10 and 5 ([call reference](../../docs/video-models.md#seedance-byteplus-modelark)). Its opening image guides composition. Veo can generate dialogue when the board explicitly selects `videoDirection.dialogueVoice: "model_generated"`. Its Standard/Fast asset mode accepts up to three images of one subject. The planner reports any required input the selected operation cannot send before approval.

Seedance 2.0 reference mode binds composition images by shot ID and numbered image within one scene request. Its image limit includes other reference images. A pinned first or last frame uses a different operation. Distilled LTX combined I2V takes its start and end frames separately from up to four scene-wide subject references and one background. A single character leaves three subject slots for other subjects or objects. These slots carry no shot index. The single-shot route may use its background slot for a composition guide when a subject is present. Inspect `sceneRequest.shotReferenceImages` for the disposition of each guide.

Use `video_catalog` → `video_preview` (pre-video HITL shot-image + user-language subtitle preview with required `subtitleLanguage` on `render` and approval, or explicit skip; separate from spending approval) → `video_plan` → `video_approve` (the user's yes to that scene or a standing `auto:true`) → `video_execute` for episode video. Before running an external host or Higgsfield MCP handoff, complete `video_preview` readiness first (the server includes `preVideoPreview` in handoff responses but cannot enforce subsequent external calls). The registry
contains installed adapter contracts, not a vendor availability claim. The hosted LTX API and Google Cloud Veo register their operations in `server/src/hosted-video-routes.ts`. ASTRA deployments and local MLX use their existing adapter contracts.

## Layers and selection

`video-selection.js` reads the episode snapshot and uses the pure `resolveVideoChoice`
contract exported by `production-mode.js`. Production checks use that same resolver.
It resolves pre-existing episode/shot board
choices, explicit episode overrides, then explicit shot overrides. Within a scope,
the last explicit change wins. Workspace edits affect future snapshots only.
`video-registry.ts` owns adapter discovery and derives contracts from adapter schemas;
`skills/_shared/video-catalog.json` is its committed build projection for CommonJS planners.
`node skills/_shared/model-settings.js catalog` reads the same projection.

An override replaces the whole video selection; one naming Gemini Developer API Veo previews, the legacy `omni` engine or Seedance 1.x
fails with `video_engine_unsupported`. Record the user's actual instruction:

```js
window.PRODUCTION.modelSettings = { overrides: [
  { scope: 'shot', shotId: 's1', request: 'Use Seedance 2.0 Fast for this shot',
    video: { engine: 'seedance', model: 'dreamina-seedance-2-0-fast-260128', resolution: '720p' } }
] };
```

`video_plan` accepts `episode`, `sceneNo`, a stable `requestId`, `operation` (text,
image, reference, audio, keyframe, control, extend, edit, retake) and adapter `args`.
Alternatively specify an exact `tool`. Conflicting tool/operation/model/resolution
or unknown arguments fail. Local input contents and prices are pinned in a saved plan.
ASTRA retake inherits source dimensions; planning probes the source and matches the
selected resolution without adding unsupported width/height fields.
Remote URL contents cannot be pinned; use immutable provider assets or local files.
Re-plan after changes. No network submission occurs during planning.

### Scene frames and adapter inputs

For a single LTX generation, `story_scene.videoDirection.keyframes` can pin an intermediate action state, for example `[{"frame":64,"path":"images/handle-released.png"}]`. Frame numbers start at zero for the whole scene. Use `scene.frames.start` and `scene.frames.end` for the endpoints. The GenAI image-to-video request carries the interior images in `keyframes[]` alongside its endpoints and supported speaker references. Ordinary `referenceImage` entries keep their composition-only role. The generation plan identifies the image file and frame for each pin.

Read `storyboard_read.sceneVideoTiming` before commissioning images. Each row gives the selected model, adapter, total known seconds and single-request ceiling. Use the model, operation, resolution and frame rate selected for this scene. A missing duration or undiscovered deployment limit leaves the fit open.

Write one shot per camera setup in the same physical filming location. A cut from a wide to a hand insert, or a reverse angle, starts a new card. A pan, tilt, dolly, zoom or entrance during continuous filming stays on its card. Set `videoDirection.oneTake` only for an explicitly uninterrupted scene. A duration or generation count does not specify the number of shots.

`story_scene.videoDirection.fps` sets the scene clock (default 24). Each `story_shot.timeline` records `startFrame` inclusive, `endFrame` exclusive, the incoming `transition` (open, hard_cut, dissolve or fade), and English `framing` and `action`. The board assigns stable shot IDs. Each `images[]` entry has a storyboard-relative `path`, scene `frame` and `role` (start, keyframe, end, face or outfit). Face/outfit entries name their `character`. An optional English `cue` describes the action at that frame. An ending pose may begin before the last frame. In one shot, keyframes guide continuous motion. At a cut the new setup must appear at the first frame of the next shot. Describe entrances on the shot timeline, including anyone who starts off screen.

`videoDirection.audio` names one scene-length file with any lead-in mixed in. Its `cues` pair scene frame numbers with actions. Frame 42 at 24 fps means 1.75 seconds from the beginning of the file. The saved dev A2V model conditions the scene on the continuous file. Choose `audio.mode:"mix"` with distilled I2V to mix the complete file once with native dialogue and ambience. A post-production music selection alone does not request model conditioning. Omit `args.prompt`. The planner compiles the scene from every card, and reads an explicit wording edit from `story_scene.videoDirection.prompt`. The top-level `prompt` can assert that the planned wording matches. It collects existing frame pairs, intermediate pins and video references as well as explicit timeline entries. Conflicting temporal pins require a storyboard correction.

Keep each spoken line in its card’s narration. To start a reply on the cut, add
`timeline.dialogueCues:[{lineId:"s0001-l1",frame:171}]` to the incoming card.
Its `timeline.openingPositions` uses that card’s subject image numbers. The
scene manifest keeps each line with its shot interval, cast ID and selected
voice sample. Native speech without an explicit cue keeps model pacing.
The I2V refusal includes the deployed endpoint’s input fields when discovery
succeeds. A refused request has no reservation or provider job.

A single continuous shot with intermediate guides selects the indexed keyframe route on Desktop or direct ASTRA when the saved model leaves the operation open. An explicit operation still governs. Veo Standard and Fast accept up to three scene-wide subject pictures in an eight-second reference-only request; the Lite model has no reference route. Keep the cast’s opening positions and later entrances in the scene direction.

For remote GenAI MiniMax H3, check `video_plan.promptGuidance.referenceImages` before approval.
Each picture appears once in submission order with its prompt key, label, role and source file
dimensions. A null size means the header was unreadable. These figures describe the submitted
canvas. Inspect how much of it the face or prop occupies. Check the rendered eyes, distinctive
marks, patterns and reflections at the intended shot size.

The `draft_544` workflow chooses reference sizing and uses six sampling steps.
It sends neither a custom short edge nor custom step count. The plan flags ignored overrides
with `h3_draft_controls`. Only a source video edit accepts `args.referenceImageShortEdge`
(256–2048 pixels) and `args.numInferenceSteps` (8–50, default 16).
For an authored scene shorter than the H3 minimum, finish the dialogue within the storyboard duration and direct a quiet final hold. Set `args.holdToMinDuration` to render the extra frames on the final shot. The delivery keeps the authored length.

Set scene identity images in `story_scene.speakerReferences` and positions in `story_scene.videoDirection`. A creative revision after a terminal result takes a new request ID and names the previous one in `basedOnRequestId`.

**LTX contracts checked 2026-11-22; GenAI requests go through the common API since 2026-11-25**

| Operation | Images and cuts | Audio accepted in the same request |
|---|---|---|
| GenAI scene mode (`POST /v1/generations`), distilled | One request for 1–8 shots. Each shot opens on its own picture: the first is reproduced, a later one guides. Up to four subject pictures (cast and object references) and one background span the scene. The model paces the cuts; an ending or timed picture inside a shot is left out and named. | The model's own soundtrack. The first two subjects carry pinned voice samples for the whole scene. No supplied track. |
| GenAI T2V (`text2video`) | One prompt, sent as written. Describe every cut in it. The adapter takes no `shots` text, and no per-shot frame address or image. | Generated sound or mute. |
| GenAI I2V (`image2video`), dev | Up to eight temporal images including endpoints. Shot descriptions go into the prompt. | Generated sound or mute. |
| GenAI I2V (`image2video`), distilled | Up to eight temporal images including endpoints. With explicit length and MSR image conditioning the same generation can use four subject references and one background. The two leading subjects can carry voice samples with backend support. Each subject slot spans the scene. | Generated sound or mute. Voice samples condition identity. |
| GenAI A2V (`audio2video`), dev | Up to eight temporal images including endpoints. The renderer conditions on their frame indices. | One supplied track sets the duration. |
| Desktop T2V / I2V / A2V | T2V takes text. I2V takes first/last. A2V takes an optional first image. None declares timed cuts or subject slots. | A2V takes one supplied track. |
| Desktop keyframes / direct ASTRA keyframes | Respectively 1–10 / 2–8 images with frame indices. Temporal conditioning interpolates within a shot. Neither operation exposes a frame-addressed hard cut. | No supplied track in the keyframe request. Desktop also requires an active compatible offering. |

The production [OpenAPI](https://genai.astravision.co.kr/openapi.json) exposes `VideoShot.description`, optional `audio` (text) and `transition`; the [gateway mapper](https://github.com/ASTRA-TECHNOLOGY-COMPANY-LIMITED/genai-gateway/blob/330717ba568710cac2f14130c32de6e52f90adb1/gateway/adapters/video_local.py#L141) converts those entries into prompt sentences. The official [LTX pipelines](https://github.com/Lightricks/LTX-2/blob/main/packages/ltx-pipelines/docs/pipelines.md) support indexed image conditioning and zero-blend chunk seams. The official [A2V implementation](https://github.com/Lightricks/LTX-2/blob/main/packages/ltx-pipelines/src/ltx_pipelines/a2vid_two_stage.py) accepts images alongside conditioning audio. These Python inputs and chunk seams do not supply arbitrary frame-addressed cuts in the v2 HTTP API.

`scene_inputs_unsupported` reports the complete requested scene and every unmapped input. No executable plan ID is issued. A gateway for the full busking scene needs to expose and implement timed images, two frame-addressed cuts and one continuous supplied track together, retaining identity references separately when requested. The offline multipart adapter in the EP01 regression exercises that contract without publishing an endpoint or submitting a job. A compatible subset, such as a one-shot A2V with first/last images, uses the real adapter and its existing request body.

GenAI I2V on `ltx-2.5-22b-distilled` can combine a first image, optional last
image and four subject references plus one background. `video_plan` keeps the
temporal frames distinct from `references` and hashes every submitted local
image. The gateway refuses an unsupported combination at submission; no reference is dropped and
the saved model stays. Dev takes temporal pins. Direct Desktop I2V takes
the two endpoints. See [GenAI image conditioning](astra-genai.md).

For reference-mode shots, the planner binds each named principal’s sheet panels and selected voice. Set a camera subject and view or specify the body view per character in `visual.characterInputs`. Veo can carry visual references on eligible models. Native spoken performances need a voice-capable adapter.

Seedance reads visible principals, camera subjects and on-screen speakers on each card, including older boards. Give an ambiguous performer a body view or specify `visibility: "body_only"` or `"hands_only"` for that crop. A rear view uses the same sheet and keeps the face out of the crop. Set `visibility: "face_visible"` and a body view for a performer who turns to show their face. Keep a speaker heard over an insert in `off_screen` delivery. Register the sheet before using it. The managed plan pins the active account-scoped asset, the digest and the numbered provider slot. Read `characterBindings` beside the quote. A missing input appears in the storyboard and in the planning tool’s structured error, with no executable plan.

For a reviewed Seedance original, select `faceTaskId` and a storyboard-relative `faceReviewPath` on the same character input. The review JSON records `character`, `providerJob` and `status: "passed"` after checking that performer in the actual take. The planner pins the review digest and verifies the provider task. A failed or missing review requires a new appearance decision. What to do when a cast input fails:

| Finding | What to do |
| --- | --- |
| Missing face, unknown view, wrong owner or missing voice | Correct the named shot or sheet and plan again. The blocked record carries no price, reservation or attempt. |
| No active registration, or entitlement denied | Register the selected panel or resolve the account entitlement. Planning never substitutes another face. |
| Asset upload processing, failed or uncertain | Poll or reconcile it by its existing ID or receipt. Inspect a rejection before submitting a revision. |
| Approved asset or panel changed | Plan again and check the new slots. A confirmed failure before submission releases the reservation and the attempt. |
| Video submission uncertain | Recover with the existing request and provider task ID. Without a task ID, keep the reservation until it is reconciled. |

Character speech also uses the [voice continuity contract](../produce/references/voice-continuity.md).
The planner adds stable acoustic descriptions and, on audible Seedance reference
requests, pinned character samples with explicit speaker/image/audio mappings.
It saves original `sourceArgs` separately from the compiled request and records
`voiceContinuity` with hashes, warnings and four independent `not_reviewed` fields.
Revalidation includes dialogue, acting, cast voice settings and sample bytes.
The catalog's `voice.lane` is `reference` (sample imitation), `supplied` (animates supplied
speech), `conditional_reference` (GenAI distilled I2V with subject images) or `none`.
For the conditional lane, `voice.dialogue` is `requires_subject_references`. Keep the opening
frame in `imagePath` and place each voice sample in its subject reference’s `audioPath`. `video_plan` refuses a spoken cut
on a `none` lane as `voice_lane_required`; narration over a non-speaking picture passes on any
adapter. These fields never certify perceptual consistency or exact lip sync.

`video_execute` takes `episode` and `planId`. It rechecks selection, inputs, prices,
provider configuration and disabled-tool settings, then reserves budget under an
exclusive filesystem lock before dispatching the adapter. It never switches engines.
Quality scores, storytelling choices and review stamps are not execution gates.

## Spending authorization and receipts

`PRODUCTION.videoAuthorization.maxUsd` is the one ceiling routing enforces; when it is
absent, routing falls back to the legacy quote — `PRODUCTION.approval` (its
`quoteFingerprint` must still match the board) and `videoBudgetUsd`.
The channel's `video_budget_usd` and the project's `production.episodeBudgetUsd` are
planning ceilings routing never reads; the author carries the applicable one into
`maxUsd`. For an explicit spending instruction not represented by the legacy quote,
record its reference and limits without manufacturing approval:

```js
window.PRODUCTION.videoAuthorization = {
  reference: 'The actual user instruction or standing authorization reference',
  maxUsd: 10, maxConcurrent: 1
};
```

Limits apply per episode across processes on a local filesystem. The cap includes
completed estimated/settled costs, pending reservations and imported historical
video events. Unknown historical spending stops migration; reconcile it against
provider billing first, then record the total as `videoAuthorization.openingSpendUsd`,
which replaces the event import when the episode's routing state is first created. This is an application reservation limit, not a provider-side
guaranteed invoice cap. Self-hosted API cost is zero; infrastructure is excluded.
Seedance reserves padded pixel costs and maximum reference duration, then settles
reported completion tokens. Other providers retain the quoted estimate, explicitly
not measured billing. Provider price changes can exceed a pinned estimate.

A stable `requestId` identifies one logical attempt. Completed requests return the
cached result. Pending or ambiguous requests never submit again. Each episode allows
ten managed generation attempts per scene, generation part or shot-video shot, including the first. The server counts
jobs by the scene number in the original plan, including failed jobs. Edits keep the
scene's count, and a shot moved to another scene carries no attempts with it.
Historical jobs with a scene number count toward that scene; shot-only jobs still
count toward episode spending. Old board `maxAttempts` fields are accepted for
compatibility with saved boards and approved quotes. Managed ASTRA audio requests bind
`maxAttempts: 1`; explicit multi-generation adapter retries are rejected.
The retired [shot-render CLI](../produce/references/render-astra-shot.js) directs existing callers to the scene planner.
If an adapter unexpectedly submits multiple jobs, every reported provider ID is
retained and the request remains ambiguous even if the adapter returns an earlier clip. `video_status`
reads the original provider ID, reserved cost, tokens and result without network I/O.
A request the provider explicitly rejected (a 4xx on submission, an adapter error before
submission, or a job the provider reports failed) closes as `failed` and frees its
concurrency slot; one never submitted is settled at $0, a submitted one keeps its
reservation until reconciled. After a timeout or crash, inspect that provider ID at the
provider, then close the request with `video_status action:reconcile` with the terminal
`evidence` and the verified `spentUsd` (`executorStopped:true` for a request still marked
submitting). Do not release reservations, invent a new request ID or delete state
merely because the client timed out. A `state.lock` whose owning process has exited on
this host, or that is older than a minute, is recovered by the next transaction.

Managed requests write the existing usage event stream once after dispatch, using
normalized arguments. Legacy cost reports remain estimates. Routing state is the
budget authority; repeated cached reads never add a charge. State, plans and input
hashes live under the episode's `.work/video-routing/` and are local artifacts.

## Compatibility and boundaries

Existing video tools accept `videoContext: {episode, sceneNo, requestId}` and use the
same service. Video plans, approvals and execution require the destination's selected
workspace to be ready. A direct adapter call needs episode context or a channel asset
under that ready workspace. Calls without a selected project stop before generation.

Host selection returns `host_handoff`. The host CLI owns its tools, allowance and
execution; MCP cannot enforce those calls. `video_execute` refuses host plans rather
than substituting an API. Speech planning in snapshotted episodes derives synchronization
capabilities from the registry and rejects conflicting caller claims. Capabilities are
adapter input contracts, not a guarantee that generated lip movement is correct.

Migration: preserve snapshots and existing choices, obtain the installed catalog,
plan a complete scene, then move callers to plan/execute or add `videoContext`. Confirm
historical spend before the first managed call. Add a new provider by implementing
its adapter/schema and registering its deployment; update pricing and behavioral
tests, regenerate the catalog/bundle, then expose it in settings. An engine that
submits, recovers and verifies its own delivery also registers a `VideoLifecycle` in
`server/src/video-lifecycle.ts`. One priced by a live quote fills in `quoted`, and its
provider must spend a quote at most once. The lifecycle reports what it saw. Approval,
budget, attempts and the stored job stay in `video-routing.ts`. Research alone
never enables an unimplemented API.

## Dialogue coverage and native renders

On a version 2 board, keep consecutive attributed turns on one continuous camera run up to 14 seconds. Legacy shot boundaries keep their original speaker rules. Silent listeners may remain visible. Each native render binds the selected adapter's number of pinned voices, and `video_plan` reports a render over it (`scene_render_voice_limit`). A distilled LTX render can bind two pinned voices to the first two subject slots. A scene with cuts can use different subjects on successive child renders. The hosted reference adapters receive their own ordered pictures and voice samples. On their reference-only routes the opening picture guides composition. A hosted LTX audio-to-video request takes the composed track as `args.audioPath`.

For a thought, use closed-mouth action and put the exact words, speaker and private
delivery in the native-soundtrack request. Stop and report the limitation if the
selected operation cannot carry that delivery.

GenAI and LTX API image-to-video plans without dialogue default to a scene soundtrack.
Describe the room tone and the sounds made by visible actions. Set `generateAudio:false`
when effects and ambience will be supplied in the edit.

## Plans, candidate takes and local review

`video_plan` compiles the storyboard's `performance` events and the current camera
settings through the same compiler as `speech_manage plan_video`. It preserves action
order, concurrent speech/action groups and lead-in/tail-out. Attached, hash-matching
speech can supply measured intervals; native speech stays `model_timed` until measured.
Do not invent timestamps for unresolved speech. MSR dialogue is added once with its actual image and audio bindings. Save prompt changes
on the storyboard scene and plan again. Keep all of the original scene’s shot directions in one request, or each part's in its own request for a scene generated in parts.

Optional `visual.references[].preserve` and `.avoid` are arrays of English instructions.
They say what to retain and what not to copy from that reference. Image authoring keeps
these fields when refreshing the same reference, and video mapping carries them to the
actual input slot. A reference used only for the opening image is not claimed as a
separately submitted video input.

Use `purpose: "draft" | "final" | "revision"`, `basedOnRequestId` and `changeNote` on
`video_plan` to compare takes. These fields do not change models or resolution. An
optional cheaper draft uses a supported, explicitly selected setting; never switch the
saved model silently or force every shot through two generations. A new high-resolution
take can drift from the draft. Every attempt keeps its own output filename, plan and
receipt; execution refuses to overwrite another candidate. These are all real attempts
under the existing budget and concurrency limits, not extra free retries.

`video_status {episode}` reads the episode's candidate list without provider calls.
`storyboard_read.videoProduction` returns the same view. The shared board shows the
saved authored prompt, final adapter prompt, reference/voice mappings, changed inputs,
candidate lineage, attached file, costs and recorded runtime endpoint. Completed-shot
counts deduplicate attempts and require a local output; review counts remain separate.
Only a matching bound file with explicit review evidence counts as reviewed. A missing
background hash check leaves claimed review passes unverified (`reviewedShots: null`),
not zero; an explicit read or HTML export verifies the attached bytes. A missing
runtime observation or unmeasured duration is unknown, never a fabricated healthy state
or ETA. API cost zero excludes hardware and elapsed time.

The board loads `video-production-data.js`, a local snapshot refreshed by planning,
state changes, storyboard/speech edits or `storyboard-html.js`. Reload the page after
changes. Background exports do not rehash all media; an explicit read/export checks
input bytes. The snapshot is advisory and cannot execute, approve, attach or retry a
request. Use `speech_manage attach_video` for a chosen take so existing speech and
performance binding checks still apply. Provider credentials, full result payloads,
signed URLs and arbitrary request fields are not included in the snapshot.

When repairing a reviewed defect, start with the smallest applicable change: trim an
ending, adjust volume, upscale resolution, revise speech, or fix the source image or
staging before regeneration. Keep the original file. Dubbing native dialogue can break
lip sync; do not apply it automatically. Unknown submissions retain their original
request ID and reservation; the review view supplies the same-request status command.

## Model-specific scene prompts

`video_catalog {engine, operation}` returns each matching adapter's `sceneWritingGuide` with its parameters as JSON Schema: `parameters.common` holds the names that mean the same on every video adapter that takes them and `parameters.options` the adapter's own. A row whose model family has a reference page names it as `promptReference`. `video_plan` returns the ordered storyboard shots in `sceneRequest`, the selected writing rules in `promptProfile` and, in `promptGuidance`, the writing sentence for the selected model, its reference page and an `advice` entry for each count outside the range the vendor's guide recommends. Advice is said beside the plan: it never refuses one and is not part of the manifest an approval signs. The profile gives the cut timing style and reference labels for the selected operation and model version. The compiled prompt in `args.prompt` contains the actual directions. Across adapters, the compiled prompt follows the action and the cue for each change of view. Seedance uses numbered shots. The request carries the scene or part duration. Internal frame slots support reference binding and editing.

Keep each physical action's starting state, performer, movement and ending state on its camera run. Write who lets go, whose hands stay clear and what moves next when that order matters. A generated take can show the correct four views and reverse one of those actions. Check the original video before selecting a take or changing a model default. A comparison can keep the model, prompt, opening picture and settings fixed while changing one supported input.

## Gemini Omni 1.2 Flash

An explicit `{"engine":"gemini-omni","model":"gemini-omni-1.2-flash","resolution":"720p"}`
uses Google's paid Interactions API with `GEMINI_API_KEY` or `GOOGLE_API_KEY`.
Respect the workspace's media route. This direct provider never replaces a failed gateway request.
Older `omni` selections still need migration.

Use `video_catalog {engine:"gemini-omni"}` and the [Omni prompt guide](../generate-cut-videos/references/prompt-gemini-omni.md).
Episode plans require the storyboard opening. Choose `image` for a pinned start and optional end,
or `reference` for up to six pictures including the opening guide. Text-only generation is for
channel assets. Use 24 fps and 3–15 whole seconds, up to 10 seconds with both endpoints.
Select `360p`, `720p`, `1080p` or `4k` with `16:9` or `9:16`.

Keep the separate speech engine at `none`. A speaking scene needs
`videoDirection.dialogueVoice:"model_generated"` and permission to use an unpinned voice.
The provider stores background requests and returns a file URI. After an interrupted download,
use `video_status` with `action:"refresh"` and the same request ID.
See [requests, prices and storage](gemini-media.md#video-request-and-recovery).

## LTX and Google Cloud Veo

Select the engine, model and resolution in the project's video settings. The operation is optional. Use the same managed call across the gateway LTX, hosted LTX and Google Cloud Veo deployments:

```json
{"episode":"/absolute/episode","sceneNo":1,"requestId":"scene-1","maxCostUsd":2}
```

The planner reads the saved choice and the storyboard. Each provider adapter serializes its own request. A numeric `maxCostUsd` caps the planned reservation. The gateway needs an explicit reservation and uses that amount when no legacy `args.reserveUsd` was supplied. Hosted adapters compute their quote from their price table. Approve and execute the resulting plan ID in the usual way.

| Storyboard input | Gateway LTX | Hosted LTX | Google Cloud Veo |
| --- | --- | --- | --- |
| First and optional last frame | Image-to-video, `image_uri` and `last_frame_uri` | Image-to-video, `image_uri` and `last_frame_uri` | Image-to-video, `image` and `lastFrame` |
| Character references | Distilled I2V combines the opening with subject images when supported. Spoken MSR accepts subject images and a background. | The image endpoint requires an opening and has no subject slots. | Standard/Fast accept 1–3 images of one subject for eight seconds. A timeline pin cannot accompany the assets. |
| Continuous supplied speech | Dev A2V accepts the authored audio track. | Audio-to-video takes the supplied track, which sets the duration. | Veo can synthesize the authored dialogue when the scene permits model-generated voices. It cannot take a supplied recording. |

An explicit operation must agree with the scene speech route. The planner reports inputs that the selected deployment cannot represent before approval. The hosted LTX API uses `LTX_API_KEY`. Local LTX and gateway deployments retain their own settings.

For Google Cloud, enable the Vertex AI API in your billing project, grant the caller prediction access and configure Application Default Credentials (for local development, `gcloud auth application-default login`). Set `GOOGLE_CLOUD_PROJECT` in the MCP server's environment. For workload credentials, ADC also supports `GOOGLE_APPLICATION_CREDENTIALS`. Restart the MCP server after changing its environment. The adapter calls `us-central1-aiplatform.googleapis.com`. [Google Cloud authentication](https://cloud.google.com/docs/authentication/provide-credentials-adc) · [Veo model specifications](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/veo/3-1-generate)

| Example saved video choice | Production use |
|---|---|
| `{"engine":"ltx-api","model":"ltx-2-5-pro","resolution":"1920x1080","operation":"audio"}` | Drive a clip with the supplied character track. Non-speaking shots use the existing image route. |
| `{"engine":"veo","model":"veo-3.1-fast-generate-001","resolution":"720p","operation":"image"}` | Animate a JPEG or PNG opening and optionally pin the ending. Set scene sound or use external narration. |

Veo also accepts text-only requests and extension of a 1–30 second 24 fps MP4 by seven seconds. A scene with a pinned opening uses the image route. These provider operations remain available for configured channel assets. Each call produces one local MP4. Lite (`veo-3.1-lite-generate-001`) supports text, frames and extension. Lite is a Google Cloud preview with fixed-quota or provisioned-throughput access. Check the project quota before selecting it. Standard supports 4K. Fast and Lite expose 720p/1080p. A saved Gemini Developer API preview ID requires an explicit model change. Rates in the episode estimate distinguish Google Cloud audio and silent seconds from the historical Gemini rate keys.

The Veo adapter sends one `instances` entry with an English `prompt`. Image requests carry `image` and optionally `lastFrame`. Reference requests carry `referenceImages` entries with `referenceType: "asset"`. Extension requests carry `video`. Local media becomes `{mimeType, bytesBase64Encoded}`. The `parameters` object includes `sampleCount: 1`, aspect ratio, resolution and the sound flag. Text and frame requests take 4, 6 or 8 seconds. Submit with `predictLongRunning`, then send the returned operation name to `fetchPredictOperation`. The local tool schemas in `tools/list` specify the required paths and defaults for each operation. [Veo API reference](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/model-reference/veo-video-generation) · [LTX API specification](https://docs.ltx.io/openapi.json)

Use `video_status` with the original request ID and `action:"refresh"` after an interrupted hosted LTX or Veo request. The provider job ID is recorded before polling. A submission with no known provider ID requires reconciliation; for a GenAI gateway request, `astra_genai_jobs` lists the token's recent jobs as evidence of whether it is still running, finished or failed. Repeated status reads never submit a generation.

### Adding a hosted provider

Implement wire requests and status decoding in a provider module. Register each operation in `server/src/hosted-video-routes.ts` with its input schema, model constraints, frame and sound capabilities, duration grid, configuration check, preflight, generator and status reader. The MCP tool definitions, dispatch, catalogue, duration planning and status recovery consume these registrations. Providers own authentication, data transfer and unit prices. Add the billing mapping to `usage-ledger.ts` and the rates to `prices.tsv`. Register model selection and any new image binding in the shared planner. A visual reference operation can declare voice support independently of its image inputs. Verify the existing LTX contracts and the new provider's mocked submit, poll, output and failure cases before building the distribution.

## Higgsfield storyboard scenes

When a channel names the Higgsfield MCP, select `engine:"higgsfield"` on the project or on the episode's requested model override. The GenAI gateway calls that MCP with the storyboard's prompt, character sheets, shot pictures, voices and motion clips. For `wan3_0`, follow the [direct call](../storyboard/references/action-direction.md#action-references-by-model). The default recommendation is `seedance_2_5` at `720p`. Use `video_catalog {engine:"higgsfield",operation:"reference"}` to inspect Seedance Standard, Flash, MAGI 2 and [Muse Video 2](#higgsfield-muse-video-2). Picture, voice and motion references come from the storyboard. Frame intervals and ordered speaker turns become one model request per scene. The production forecast shows which scenes need a live workspace credit quote. The `video_plan` receipt supplies that price.

1. Call `video_plan` with the episode, scene number, a stable request ID and the authorized USD reservation. An optional `args.maxCredits` limits the separate Higgsfield quote. Example: `{"episode":"/path/to/episode","sceneNo":2,"requestId":"scene-2-take-1","maxCostUsd":1,"args":{"maxCredits":42}}`. Use the user's actual limits. A reservation is a bookkeeping amount in USD. The provider quotes its own credits.
2. Inspect `args.prompt`, the media roles and their confirmed IDs in `higgsfieldQuote.medias`, the provider workspace, credits and gateway origin. Seedance uses numbered image, audio and video references. Seedance first and last frames occupy separate endpoint roles. MAGI 2 accepts 1080p and requires frame and reference modes to stay separate. Each model accepts a whole 4–30 second scene. Timed interior keyframes and synchronized input dialogue require another operation.
3. Show the resulting plan and quote. After approval, record `video_approve {episode,planIds:[planId],request}` and call `video_execute {episode,planId}`. Only this quote can spend the approved credits. Planning, approving and refreshing submit no job.
4. After a dropped connection, use `video_status {episode,requestId,action:"refresh"}` with the original request. If the gateway still has a valid unclaimed quote, refresh returns `reserved` and the same approved plan can execute again. An expired unclaimed quote closes with zero spend. Create a new request ID and show its price for approval. For a claimed quote, refresh follows the existing job. An uncertain downstream submission with no provider ID requires account reconciliation.
5. Select the delivered take for the scene and review its framing, faces and spoken lines before assembly. The candidate and player check the downloaded bytes against the job receipt. A changed file can be restored from that same job. The planner honors the board's generated-audio choice across every shot. The delivery checks its soundtrack, duration, aspect ratio and native resolution tier.

The gateway operator binds the caller's gateway token to a dedicated Higgsfield MCP workspace. The plugin sends its normal gateway credential to `https://genai.astravision.co.kr`. The gateway holds the delegated Higgsfield credential and retains the original MCP session for quote replay. [Higgsfield integrations](https://higgsfield.ai/enterprise-help-center/platform/integrations)

### Higgsfield Muse Video 2

Select `{"engine":"higgsfield","model":"muse_video_2_0","resolution":"720p"}`.
Keep the episode speech engine at `none`. Muse generates sound with every clip, including
off-screen words, narration and private thoughts. Describe silence in the prompt.
Use the returned [Muse prompt](../generate-cut-videos/references/prompt-muse.md) and
compact tags such as `@Image1`, `@Audio1` and `@Video1`. A storyboard image guides
composition. Muse cannot pin a frame. Use up to 20 images, five audio references and
five videos. Each input video needs at least four seconds and together they can run
up to 30 seconds. The output takes 4–30 whole seconds at 720p. Keep shorter board limits.

The storyboard operation stays `reference`. The planner chooses the provider mode.
A motion guide alone uses `generate`. Set `videoDirection.sourceVideoPath` to edit
one local clip (`video_edit`) or `videoDirection.continuation.sourceVideoPath` to
continue one (`video_extend`). The source is the first video. Further motion
guides follow it only on extensions. The output of an extension is the new part.

Use the managed quote and receipt flow above for the gateway. For an explicitly
selected host Higgsfield MCP workspace, pass `higgsfieldHandoff:true` to
`video_plan` with the same board, request ID and reservation. This exports local
inputs only. It returns no executable plan and spends no credits.

1. Verify the selected workspace and the live `muse_video_2_0` card. Check every
   file against its SHA-256 in `mediaInputs`. Upload and confirm those files on the
   selected workspace. Add `medias` to the returned `params`, mapping each entry
   in order to `{role, value: confirmedMediaId}`. Leave fixed resolution and audio
   controls out of the provider request.
2. Call `estimate_video_cost` once for that request. Inspect the exact credits,
   prompt and inputs. Stop on adjustments, missing roles, or any exceeded limit.
   Obtain approval for this quote and workspace. Recheck the board digest and
   inputs before submitting the approved quote reference once.
3. Keep the workspace, quote, request ID, digest, confirmed media IDs, cost and
   provider job ID with the take. After interruption, recover that job. Verify
   the original full frame, duration, spoken lines and sound before selection.
   Report this as an external MCP take. It has no managed gateway receipt.

If the gateway or host MCP is unavailable, report the limitation. Never switch
routes after an error without approval or use an export to repeat an uncertain job.

## Shot character references

Storyboard cards keep face thumbnails. Still generation keeps its own inputs. A video request
sends each selected principal as one sheet on every model. The planner builds it from the registered
panels, left to right: face, front, side, back (2848 × 1152). Without a side panel it holds face,
front and back (2048 × 1024). The opening picture supplies composition. Follow the shot framing,
expression and wardrobe.

| Shot | Video character pictures |
| --- | --- |
| One lead, at any size or in a turn | Sheet |
| Fixed rear | Sheet. Keep the face out of view. |
| Two leads | One sheet each |
| A front or back panel is missing | Face alone |
| A portrait the user picked for the scene | That portrait, plus the requested body panel if the operation has room |
| Larger cast | Reserve speakers, then explicitly selected principals, then other leads. Check omissions against the opening composition. |
| Hands or detail with a named owner | Sheet for identity only. Keep the crop and any off-screen delivery. |
| Object without a character | No portrait |

First-frame operations use the prepared shot picture. Veo asset mode takes one subject.
MiniMax and HeyGen hosted requests allow two distinct principals under `msr_character_limit`.
The GenAI H3 and LTX scene routes allow two character images total. Reserve shot compositions
before adding a body panel to a picked portrait. Other adapters use the selected model's available slots.
GenAI H3 can bind a native off-screen speaker on an insert. LTX stops if the selected route
would require external speech. Hosted MiniMax and HeyGen reference calls reject a voiceover.
Keep the exact line on the native soundtrack and resolve unsupported delivery before submitting.
Keep a selected facial original. Legacy video boards without a complete registered set keep
their available inputs. For standalone MSR, an explicit `referenceLayout` selects the older
panels or registered combined reference.
Seedance requires approval of the exact `sheet-<digest>.png`. An approved face does not cover it.
A changed or added panel makes a new sheet, which needs its own approval.
