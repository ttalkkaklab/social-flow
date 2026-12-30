# Character Sheet, Wardrobe, Voice & Prop Directives

> Canonical domain directives extracted from [CLAUDE.md](../../CLAUDE.md). Precedence: later-dated directive wins.

## Contents

- [Commercial product parity (user directive, 2026-12-30)](#commercial-product-parity-user-directive-2026-12-30)
- [Clothing follows the selected video (user directive, 2026-12-23)](#clothing-follows-the-selected-video-user-directive-2026-12-23)
- [Side view on the character sheet (user directive, 2026-12-23)](#side-view-on-the-character-sheet-user-directive-2026-12-23)
- [Character registration and voice matching (user directive, 2026-12-23)](#character-registration-and-voice-matching-user-directive-2026-12-23)
- [Character proportion baselines and review gate (user directive, 2026-12-20)](#character-proportion-baselines-and-review-gate-user-directive-2026-12-20)
- [Google Flow character registration before any Flow work (user directive, 2026-12-19)](#google-flow-character-registration-before-any-flow-work-user-directive-2026-12-19)
- [Character sheet voice samples (owner directive, 2026-12-01)](#character-sheet-voice-samples-owner-directive-2026-12-01)
- [Character sheet clothing (user directive, 2026-11-21)](#character-sheet-clothing-user-directive-2026-11-21)
- [Props from the real thing (user directive, 2026-11-21)](#props-from-the-real-thing-user-directive-2026-11-21)
- [Character build across outfits (user directive, 2026-11-29)](#character-build-across-outfits-user-directive-2026-11-29)
- [Head against body (user directive, 2026-11-21)](#head-against-body-user-directive-2026-11-21)

## Commercial product parity (user directive, 2026-12-30)

This is a narrow exception to guided automation (2026-10-16) and the checks removed for speed (2026-10-31). It applies only when `storyboard/commerce.json` is `confirmed` and the episode carries the link.

Real listing photos define the product. Generated sheets, stills and clip frames never do. Each declared product read needs a current `commerce_parity` pass on a submitted still, with no failed still, before `flow_session` or `video_plan` starts a new request. Observation, download and recovery of submitted jobs never wait for it. Modes, takes and other shots receive advice only. The finished master needs its own pass before publishing with a link.

## Character proportion baselines and review gate (user directive, 2026-12-20)

Across all channels, enlarged close-up face panels, headless body panels and `physical.proportions` wording alone do not keep image models from enlarging a character's head. Maintain real character sheet proportions from outfit previews and shot images through video inputs with `character_proportion`:

1. **Versioned face-and-body baseline references:** Register each character's approved `full_body` reference showing face and body together (`showsFaceAndBody: true`), plus optional framing/viewpoint references (`upper_body`, `three_quarter_body`, `medium_close_up`, `outfit_preview`), in `assets/characters/<id>/proportion-references.json` via `character_proportion action:"register_baseline"`. Reuse the active approved reference automatically in `shot_image`, `character_proportion action:"plan_outfit_preview"`, and `flow_session sheets`. Changing `heightCm` or `physical.proportions` in `identity.md`, or modifying a baseline file, marks the baseline stale until a new version is registered.
2. **Visible-metric comparison with uncertainty routing:** Review generated shot images, outfit previews and externally imported/Google Flow images with `character_proportion action:"review"`. Measure only visible metrics per character — `headHeightToBodyHeight` (`headsTall`) for upright unoccluded full-body figures, `headWidthToShoulderWidth` at a comparable viewpoint for upper-body or frontal shots, and optional `headHeightToTorsoHeight` — recording measured values, baseline values, confidence, head scale, correction factor and deviation in a SHA-256-bound receipt. Profile, rear, occluded, seated/bent, foreshortened, bulky-garment, low-confidence or viewpoint-mismatched cases route to `manual_review` rather than issuing false pass/fail verdicts.
3. **Video promotion gate and proportion-preserving correction:** Both `video_plan` (and `video_approve`/`video_execute`) and `flow_session` (`diff`, `sync`, `draft`, `generate`, `batch`) refuse to promote shot pictures or costume sheets that fail proportion review (`proportion_out_of_spec`), await manual review (`proportion_manual_review_required`), or lack a current review for a visible character with an approved baseline (`proportion_review_required` / `proportion_review_stale`). Resolve `manual_review` explicitly with `character_proportion action:"resolve_manual"`. For out-of-spec results, generate a new versioned image via `character_proportion action:"plan_correction"` or `shot_image {editExisting:true, fixProportion:true}` — attaching the candidate, approved proportion baseline and registered face panel to rescale only the head-to-body ratio while preserving facial identity, outfit and shot composition — then re-review with `previousImageSha256` before video promotion. Legacy channels without `proportion-references.json` keep existing behavior.

## Clothing follows the selected video (user directive, 2026-12-23)

Once a clip is selected for a shot, it decides how each visible person's clothes look in later shots
with the same outfit. An earlier still or the clothing on a character sheet does not.

1. **Source:** Approve a frame of the selected clip per person and outfit with
   `character_proportion action:"approve_outfit_frame"`. Open the extracted frame before approving it.
   A frame expires when the selected clip, its bytes, the frame or the recorded outfit changes. A shot
   covered only by expired frames stops until a new one is approved.
2. **One role per picture:** The face panel gives the face and hair, the body panel and proportion
   baseline give the build, the outfit frame gives the clothing, the staging guide gives position and
   framing, and prop pictures give props. Name the person each picture belongs to.
3. **Review:** Compare the visible neckline, straps or sleeves, layers, fit and silhouette with the frame.
   A visible clothing difference fails in any posture. Hidden parts, another side and silhouettes in
   another pose need a person's comparison. Never estimate or record body sizes.
4. **Direct Flow and other imports:** Record the pictures actually attached. Without the list, or without
   the outfit frame in it, the picture waits for a person's comparison.
5. **Correction:** Edit only the parts found different. Keep the other people, poses, camera, light and
   background.

Episodes without an approved outfit frame keep their existing checks.

## Side view on the character sheet (user directive, 2026-12-23)

A character sheet holds four panels: face close-up, front, side and back. The front, side and back are
headless. Make all four for a new character. Video calls send the four views as
[one sheet per character](storyboard-and-shot-video.md#shot-character-references-user-directive-2026-12-23).
On Flow, `flow-turnaround.png` shows front, side and rear once a side panel is registered.

Before drawing a shot image or any other picture from a character's sheet, check all four panels. If one
is missing, ask the user whether to complete the sheet first or continue with the current views, then
follow the answer. `shot_image` stops with `character_sheet_incomplete` until it has the answer and keeps
it for the episode in `storyboard/sheet-decisions.json`. A sheet that loses another view is asked about
again. A missing face, front or back has to be made before a picture is drawn. `video_plan` lists the gap
in its advice; raise it with the approval question. An unattended run with nobody to ask continues with
the current views and names the gap in its report.

## Character registration and voice matching (user directive, 2026-12-23)

On Flow-bound channels including Isekai Minimap, sync every new or updated sheet
to Google Flow even for characters without an episode. Keep the selected video
provider. Run the registration steps below for the current portrait and turnaround.
Compare the full channel roster with the live project when syncing all sheets.
`pendingCharacters` covers only the episode cast. Voice-only roles need a voice
library link and no portrait. Report any missing project, image or voice separately.

Follow [Flow voice sync](../../skills/_shared/flow-voice.md). Preserve the original
sample. Listen to the Flow preview beside it, preferably on the same line. Check
timbre, pitch, phrasing and pronunciation. If the match is uncertain or poor, keep
the original and report the voice as pending. Once the match passes, download the
original WAV, verify its digest and voice ID and play it from the sheet. Use this WAV
for GenAI and the same linked Flow voice for Flow. Check future episode pins and
variants against that pair. Leave previous episode pins intact.

## Google Flow character registration before any Flow work (user directive, 2026-12-19)

Before any Google Flow work on an episode — including shot image generation (Nano Banana in Flow),
shot asset uploads, drafts, video generation, batches, or direct Flow editor prompting — register
every non-`voiceOnly` character in the episode cast inside the bound Flow project first. Follow
this order without skipping: bind or create the channel's Flow project (`flow_session bind` /
`create`) → inspect `sheets` (`pendingCharacters`) → upload each character's `face` (and current
`flow-turnaround.png` when present) with `sync {sheets: true}` → register every required character
with `character` → confirm `pendingCharacters` is empty before touching any shot image, shot
`sync`, `draft`, `generate`, `batch`, or editor prompt.

This prerequisite applies across the entire episode cast, even on shots that show no character on
screen (establishing shots, inserts) or modes that omit sheets from attachments (Frames,
`openingContains`, `storyImages`). Voice-only cast (`voiceOnly: true`) are exempt. `flow_session`
enforces this gate on shot `sync`, `draft`, `generate`, and `batch`, and the live driver verifies
that every required character is still present in the bound project before approval and generation.

For each shot, compare the visible cast in the board and opening with `diff.visibleOwners` and `diff.characters`. Correct missing or extra people on the board before proceeding. For any visible cast, plan Ingredients (`/video`, `mode: "ingredients"`) from the first diff. Get explicit agreement to use the opening as a composition guide (`compositionGuide: true`). It cannot pin the first frame. Frames (`/animate`) invalidates character mentions even with a reviewed Start. A visible name and enabled Generate button do not prove attachment. On `character_ingredients_required`, omit `openingContains` and `endFrame`, refresh the Ingredients diff and check all references before charging. If the user requires an exact Start with characters, explain the conflict and stop. Reserve Frames for shots without visible cast. Shots may show four or more visible characters, including teachers and bystanders (user directive, 2026-12-25): every non-`voiceOnly` episode character still registers in the bound project, Ingredients attaches at most three registered `@` Characters (visible speakers first, then principal cast, then bystanders), and Image 1 carries any remaining silent visible cast (`diff.openingOnlyOwners`). Only shots with more than three visible speakers fail `character_limit_exceeded`. Keep off-screen speakers out of the visible cast. Never drop an actor from the board to fit the limit. By default the driver selects each registered Character via @ and checks the ordered entity IDs, names and active character materials before charging. When one visible actor speaks on screen and the reviewed shot images already show them, `voiceWithImages: true` lets Ingredients use their verified linked voice once. Check `voiceLinks[].linkedActor` against that registered Character and confirm a single active voice mention. A typed name or picture alone cannot establish identity. Stop on any mismatch. Submit videos only with `flow_session`, including batches. Never bypass a refusal with a direct editor click.

## Character sheet voice samples (owner directive, 2026-12-01)

On channels bound to Google Flow, use [Flow voice sync](../../skills/_shared/flow-voice.md)
for all character samples (2026-12-21). Store the downloaded original and pin it
for the episode. Stop on missing or stale audio. Reuse the voice across variants.

On unbound channels, use ElevenLabs `eleven_v4` for the first voice sample on
each new character sheet, including projects with local, native or disabled
episode speech. Look up voices with `tts_elevenlabs_voices` and cast one that suits
the character and spoken language. Generate the character's own line with
`character_voice_audition` and a single candidate. It saves the voice ID, WAV,
sample text and audition record. Generate three choices when the user asks for a comparison.
If ElevenLabs is unavailable, report the reason and leave the sample pending.
Keep existing sheets and episode speech settings until the user requests a change.
Channel setup alone generates no audio.

## Character sheet clothing (user directive, 2026-11-21)

For new headless front, side and rear panels, prefer a fitted T-shirt and short mid-thigh
shorts so the shoulders, waist and leg proportions read in every view. Match the
front when drawing the side and back. Keep the character's own design when clothing is integral,
inapplicable or explicitly requested for the sheet. Fitting clothes belong to the
sheet. In a shot, use the character's established outfit or the scene's wardrobe change.

## Props from the real thing (user directive, 2026-11-21)

Updated 2026-12-20. Before registering any prop, wardrobe variant or background, search,
save and inspect at least three distinct useful real pictures per sheet. For invented designs,
study close physical analogues. Record the query, each source URL, file and observation and
the combined visual direction. Generate from that evidence and compare the result with the
sources. Include one-off sets and built-in signs. Use fictional personal data and seals.

Read `storyboard_read` at `level:"assets"`. Only when neither plugin nor host search is
available, ask once whether to proceed without search for the episode. Wait for an explicit
reply. Record consent with `storyboard_apply.assetSearch` and honor it for later props,
clothes and backgrounds without repeating the question. Keep sheet and shot checks active.
Follow [prop and background research](../../skills/storyboard/references/prop-research.md).

## Character build across outfits (user directive, 2026-11-29)

For outfit previews and shot images that show a character's body, use that character's current face and full-body panel as visual references. Read the confirmed build and height in `identity.md` and include them in the image request. For a group, pair each person's references and proportions with their name and position. Product photos guide the garment's cut and fabric. Fit it to the character's shoulders, bust, waist and hips, allowing for the ease and thickness of the clothes. Before showing the result, compare the visible proportions with the full-body panel and correct any mismatch.

In groups too, `shot_image` sends the face and full-body panel of every person (2026-12-30) and reports `body_panel_omitted` for anyone the saved model has no room for. It warns when a stand-in's height differs from the sheet. `composition_check` returns `bodyChecks` for comparing each body with the Blender guide and the panel. These are advice and block nothing.

## Head against body (user directive, 2026-11-21)

Nothing on a character sheet sized the head against the body: the face panel is an enlarged
close-up, the front and back panels are headless, and the sheet's `proportions` reached only
those headless prompts (the Qwen route sent no sheet words at all). The head count is read from
`physical.proportions` ("7.5 heads tall", "about two heads tall", "3등신") and never guessed from
age, species or style; a range or two different counts reads as none. `shot_image` states it for each character and bystander wherever the crop
shows the body — the count, shape words and the head's length in cm, and that a face panel sets
no head size — and tells a set render's coloured figures apart as position, facing and height
only. A sheet without a count reads `head_count_missing` in `character_manage`
(`missing.headCount` and the sheet warnings), `character_panel` and `shot_image`. Each of these reports; none refuses.
The shape words come from twelve rows by head count, geometry only with no age or style label:
the rows at 1.5–2, 3, 7.5 and 8 heads follow the pages read, the rest are ours. Whether the
sentence moves Qwen or any saved model is not measured. Evidence and limits: [character proportion study](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-21-head-body-proportion/README.md).
