# Character Sheet, Wardrobe, Voice & Prop Directives

> Canonical domain directives extracted from [CLAUDE.md](../../CLAUDE.md). Precedence: later-dated directive wins.

## Contents

- [Google Flow character registration before any Flow work (user directive, 2026-12-19)](#google-flow-character-registration-before-any-flow-work-user-directive-2026-12-19)
- [Character sheet voice samples (owner directive, 2026-12-01)](#character-sheet-voice-samples-owner-directive-2026-12-01)
- [Character sheet clothing (user directive, 2026-11-21)](#character-sheet-clothing-user-directive-2026-11-21)
- [Props from the real thing (user directive, 2026-11-21)](#props-from-the-real-thing-user-directive-2026-11-21)
- [Character build across outfits (user directive, 2026-11-29)](#character-build-across-outfits-user-directive-2026-11-29)
- [Head against body (user directive, 2026-11-21)](#head-against-body-user-directive-2026-11-21)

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

For each shot, compare the visible cast in the board and opening with `diff.visibleOwners` and `diff.characters`. Correct missing or extra people on the board before proceeding. For any visible cast, plan Ingredients (`/video`, `mode: "ingredients"`) from the first diff. Get explicit agreement to use the opening as a composition guide (`compositionGuide: true`). It cannot pin the first frame. Frames (`/animate`) invalidates character mentions even with a reviewed Start. A visible name and enabled Generate button do not prove attachment. On `character_ingredients_required`, omit `openingContains` and `endFrame`, refresh the Ingredients diff and check all references before charging. If the user requires an exact Start with characters, explain the conflict and stop. Reserve Frames for shots without visible cast. Split shots with more than three visible characters, including teachers and bystanders. Keep off-screen speakers out of the visible cast. Never drop an actor to fit the limit. The driver selects each registered Character via @ and checks the ordered entity IDs, names and active character materials before charging. A typed name, voice asset, portrait, Start frame or `storyImages` cannot substitute for that selection. Stop on any mismatch. Submit videos only with `flow_session`, including batches. Never bypass a refusal with a direct editor click.

## Character sheet voice samples (owner directive, 2026-12-01)

Across all channels, use ElevenLabs `eleven_v4` for the first voice sample on
each new character sheet, including projects with local, native or disabled
episode speech. Look up voices with `tts_elevenlabs_voices` and cast one that suits
the character and spoken language. Generate the character's own line with
`character_voice_audition` and a single candidate. It saves the voice ID, WAV,
sample text and audition record. Generate three choices when the user asks for a comparison.
If ElevenLabs is unavailable, report the reason and leave the sample pending.
Keep existing sheets and episode speech settings until the user requests a change.
Channel setup alone generates no audio.

## Character sheet clothing (user directive, 2026-11-21)

For new headless front and rear panels, prefer a fitted T-shirt and short mid-thigh
shorts so the shoulders, waist and leg proportions read in both views. Match the
front when drawing the back. Keep the character's own design when clothing is integral,
inapplicable or explicitly requested for the sheet. Fitting clothes belong to the
sheet. In a shot, use the character's established outfit or the scene's wardrobe change.

## Props from the real thing (user directive, 2026-11-21)

Documents were drawn from imagination: a handwritten Korean will went onto its prop sheet as
"one off-white signed sheet, keep writing unreadable" and an exam result as a generic
certificate, and the user asked for research prop by prop, twice in three days. Nothing on the
prop path asked for it. So before a prop is described or drawn, the author looks up the real
thing: the rule or issuer's form that makes it genuine, and pictures of actual examples, saved
under `storyboard/images/research/<prop id>/` and viewed. `SB_DOC.props[].research` records
`{sources:[{url,title,image}], observed}` or `"none"` for a prop with nothing real to look up;
the description is written from `observed`, with the words the prop displays inside quotation
marks, and the prop's own picture is made from the saved real picture with the story's
particulars. Real logos, official seals and personal data stay out unless the user asks for that
real one. Every board write prints the props with no decision and those looked up without a
saved picture, `shot_image` warns `prop_research_missing`, and the review page shows the observed
facts, sources and real pictures on each prop card. Drafts can still be saved with missing evidence.

2026-12-04: Before depicting money, documents, signs or any object whose appearance depends
on a real issuer, place or period, search for actual examples and inspect the saved image.
This includes objects painted into a background. Mark the prop or location
`researchRequired: true`. Record the search query, source page, viewed picture and concrete
visual observations in its `research` field. Hold the affected image when evidence is missing.
Use the observations for the prop or both location panels and check the result beside the source.
Follow `skills/storyboard/references/prop-research.md`.

## Character build across outfits (user directive, 2026-11-29)

For outfit previews and shot images that show a character's body, use that character's current face and full-body panel as visual references. Read the confirmed build and height in `identity.md` and include them in the image request. For a group, pair each person's references and proportions with their name and position. Product photos guide the garment's cut and fabric. Fit it to the character's shoulders, bust, waist and hips, allowing for the ease and thickness of the clothes. Before showing the result, compare the visible proportions with the full-body panel and correct any mismatch.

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
