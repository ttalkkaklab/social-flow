# Character identity contract (schemaVersion 1)

## Contents

- [Prepare the shared sheet before episode authoring](#prepare-the-shared-sheet-before-episode-authoring)
- [Author and validate](#author-and-validate)
- [Generate and use](#generate-and-use)
- [Update without losing identity](#update-without-losing-identity)


**Automatic execution:** [Automation guidance](../../_shared/automation-guidance.md) supersedes creative quality gates, repeated approvals and review-score requirements here. Keep the concrete guidance and truthful review state. Enforce only actual runtime dependencies and the scope of external-action authorization.


Use this contract for new characters and requested character updates. `identity.md`
is the character source of truth; `profile.md` remains the channel source. Never
silently populate an existing character with the example's biography or voice.

## Prepare the shared sheet before episode authoring

Before candidate stories or scene images, inspect `assets/characters/` and read the
selected identities. Create missing identity drafts with `character_manage`: the
basics are required (pending while undecided) and unknown optional fields are omitted.
The tool exports the shared sheets immediately, even when images or voice samples are
missing; run `review-library.js` yourself after any other character file change.
`assets/characters/<id>/index.html` is generated from the bundled review template;
never hand-author a substitute HTML page or use the episode cast section as the sheet.
If an unowned HTML page conflicts, preserve it in a sibling backup before explicitly
migrating it. Do not overwrite another active session's artifacts.

Then compile the selected identities into the episode cast. New identities use
`identity.md` as the single source; `cast.json` locates it rather than creating a
parallel `identity.json`. Resolve only missing facts needed by the next operation.
A draft sheet with pending fields is valid planning progress, but the episode story waits
for media: make all four panels (`face`, `front`, `side`, `back`) for every new non-`voiceOnly`
character with `character_panel`. `story_sequence` refuses to start until every non-`voiceOnly`
`cast.json` entry has its identity and at least its face, front and back panels, warns when an
existing sheet lacks `side`, and `shot_image` asks the user before drawing from a sheet without
`side`. A template match is not a complete character, and media generation
still needs authorization.

## Author and validate

Write identities with the `character_manage` tool; it takes the basics as required
arguments and every other field as an optional one, writes `identity.md` and refreshes
the sheets. [character-identity-example.md](character-identity-example.md) is a complete
worked example, not default values. The file keeps one `# Name` heading and one fenced
JSON block with `character` and `tts`. The field catalog and validator are
`../../_shared/character-identity.js`.

| Kind | Items | Rule |
|---|---|---|
| Required basics | name (`# Name`), `identity.gender`, `species`, `age`, `role`, `summary`, `physical.heightCm` | Always present; `pending` while undecided, never `not_applicable` |
| Required media | face close-up, headless front, side and back panels | The sheet warns when one is missing; `shot_image` stops and [the user decides](character-panels.md#a-missing-panel) (`character_sheet_incomplete`) |
| Required voice | `tts` (selected voice) | `null` until a sample is generated and set; the sheet warns, and `character-sheet.js` refuses a handoff for a character with lines |
| Optional | every other catalog field, including whole groups | Omit it, confirm it, or mark it `pending`/`not_applicable` with a reason |

Each present field is `{ "status": "confirmed", "value": ... }`, or
`{ "status": "pending", "value": null, "reason": "what is unresolved" }`, or
`{ "status": "not_applicable", "value": null, "reason": "why" }` for optional fields.
A pending basic is an honest draft, never generation-ready; pending optional fields
do not block generation. Do not invent measurements to
clear validation. Height uses cm, weight uses kg; stylized subjects may leave weight
not_applicable. Relative scale specifies what counts toward height (ears, hair, tail).
Write `proportions` with one head count for the standing height — "7.5 heads tall",
"about two heads tall", "3등신" — plus any build words. The face panel is an enlarged
close-up and the body panels have no head, so no picture on the sheet shows how large the
head sits on the body; `shot_image` says it from this count, as shape words chosen by the
count (twelve rows from 1.5 to 9 heads and over) and a head length in cm, in every shot that
shows the body. The count is a design choice the sheet's
author makes with the build and height, not a question for the user. The tools read it and
never infer it: a range ("6-7 heads"), two different counts or words without a number
("natural adult proportions") read as no count, and `character_manage`
(`missing.headCount`), `character_panel` and `shot_image` report `head_count_missing`.
Adding it to an existing sheet raises the identity version, so add it between image batches;
it is no reason to regenerate panels or shots already made.
Evidence and limits: [head and body proportion](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-21-head-body-proportion/README.md).
Traits name the tendency alone; the behavior it drives goes into flaw, examples and acting.
Goal says what the character pursues; motivation says why, or stays not_applicable. Dialogue examples demonstrate the
register and vocabulary; acting describes emotional reactions and movement.
Relationships name the other character's id, address and attitude. No relationships
is not_applicable, not a fake cast member. Record fixed landmarks with anatomical
left/right when asymmetric. Review examples and numeric/visual consistency manually:
a schema check cannot prove anatomy, personality, acting or voice quality.

For dramatic characters, use the character-depth guidance linked from the channel skill.
Write how a trait affects a choice, when a strength creates a cost, and how the person's
attitude changes with a particular counterpart. Existing goal/motivation/flaw/fear/relationships
fields can express this without schema additions. Do not require a traumatic past,
self-deception or a growth arc for every role. An arc describes a possibility until the
story earns it; a new episode's temporary state does not silently rewrite shared canon.

Run from the installed plugin:

```bash
node "$CLAUDE_PLUGIN_ROOT/skills/channel/references/character-sheet.js" \
  "data/<channel>/assets/characters/<id>/identity.md" > /tmp/character-handoff.json
node "$CLAUDE_PLUGIN_ROOT/skills/channel/references/review-library.js" "data/<channel>"
node "$CLAUDE_PLUGIN_ROOT/skills/channel/references/review-library.js" "data/<channel>" --check
```

`character-sheet.js` is read-only and fails on incomplete identity or voice. It
compiles the identity to `character`, `tts`, four `direction` strings, and a source
SHA-256. Legacy sheets still render their original text, but must be explicitly
migrated before a new review pass. Preserve all existing prose and media on migration.
Resolve unknowns with the user, or retain pending; never retrofit a fabricated review.

When `voiceSelection` points to a selected audition, the compiler also exports its
recorded `voiceReference` path, file hash and TTS settings. Copy that record into the
episode cast. Missing/stale audition records produce `voiceReferenceWarning`, not
a block on stills or TTS. The video planner validates sample bytes when used; do not
substitute an old `voice.wav`. See [video voice continuity](../../produce/references/voice-continuity.md)
for provider mappings and the distinction between sample imitation and exact speech.

## Generate and use

1. Author the identity before images, then make all four panels with `character_panel`
   (`view` face, front, side, back). It builds the prompt from the sheet — the face takes
   `appearance`. The headless front, side and back take height, weight, build and
   proportions. Prefer a fitted T-shirt and short mid-thigh shorts across all three body views.
   Keep the usual scene wardrobe in `physical.outfit`. Use `wardrobe:"character"`
   when the user requests the costume on the sheet or it is part of the character's body.
   Describe structure in `appearance` — bone shape, eyes, skin, hair — and leave expressions
   out: a smile written there reaches every shot through the face panel, so the tool drops
   smile, grin and laugh clauses from the face prompt and reports them. Habitual expressions
   belong in personality or acting, and each shot sets its own with `shot_characters`.
   Do not write panel prompts by hand; `character-sheet.js <identity.md> --panel <view>`
   previews the default identity and clothing words. Write physical descriptions in
   English when possible. `shot_image` reads the character's scene wardrobe and
   adds both heights when two characters share a frame. Create separate front full-body, side full-body, back full-body
   and face close-up images following [character-panels.md](character-panels.md).
   Front, side and back are headless mannequin-style references for build;
   only the face close-up shows the head and face. Match proportions, clothing,
   colors and body landmarks across the body panels. Keep expressions, poses and
   rear-hair details as optional extras, separate from the baseline set.
2. Follow the saved image model and [image routing](../../_shared/image-routing.md).
   Generate and inspect the face close-up first, then use the identity and approved
   design references to create the headless front and the matching side and back.
   Keep each panel in a separate file. After a host handoff or generic API completion,
   register the slot in `panels.json` and refresh the sheet; on Flow-bound channels also
   rebuild `flow-turnaround.png` and resync the character after adding or changing `side`.
   Before drawing outfit previews or other character-derived pictures, check all four panels.
   Image calls take the panels as they are. The video planner builds its own sheet from them.
3. On bound channels use [Flow voice sync](../../_shared/flow-voice.md) for every voice.
   Otherwise cast one voice and generate its sample with
   `character_voice_audition` `create` and a single candidate: choose an ElevenLabs `eleven_v4` voice with
   `tts_elevenlabs_voices` for every new sheet. Use a natural line in the character's `tts.language` from `speech.examples`. The tool sets the voice
   at once (identity `tts`, `voiceSelection`, the sheet's `voice.wav` and `sample.txt`).
   Run a three-candidate audition only when the user asks to compare voices; present
   the real audio (the sheet plays the candidates) and `select` their actual choice.
   Project-init and channel `add` leave `tts` null and bill no sample. A draft without
   a generated sample must not claim a confirmed voice.
   Use the audition tool's read-only `plan` to extract acoustic targets and compare
   real voice-library metadata first. Its `target.body` (species, height, weight,
   build) sits with vocal gender, age and timbre as casting evidence: pick base voices
   whose size and resonance fit that body; it is not sent as a style control. An optional `voiceProfile` beside `character`
   and `tts` stores explicit vocalGender, perceivedAge and a compact baselineDirection.
   Unknown voice traits stay unknown; do not infer them from names or appearance.
   Gemini audition candidates carry the derived stable `tts.voiceDirection` into
   production after selection. Keep personality as casting/review context and scene
   emotion as per-line acting; never feed the full biography to a speech model.
4. New storyboards set `SB_DOC.characterSchemaVersion = 1`. Copy each compiler result
   into `SB_DOC.characters` (add shared panel paths separately, never scene images). `direction.image` feeds still
   prompts; `direction.video` feeds motion/acting prompts; `direction.dialogue` guides
   script writing; `direction.voice` guides supported speech controls. Both board and
   assembly checks reject altered identity with stale direction. Recompile from the
   current local identity before production and compare `identitySha256`; a mismatch
   requires updating the handoff and affected assets, not just editing the hash.
5. Scene emotions, poses and temporary outfits belong to scene state, not baseline
   identity. An allowed variant needs its own references before use. Neither a scene
   state nor a prompt may contradict invariants.

## Update without losing identity

Read the current source first. Change only requested fields, increment `character.version`,
and preserve every other field and the pinned TTS. If an update conflicts with an
invariant, update the affected invariant explicitly as part of the same approved change.
Do not leave contradictory instructions. Show before/after values.

Recompile, regenerate affected panels/voice samples, and export both indexes and the
sheet. Appearance changes require checking every panel; speech/TTS changes require
a new sample. Keep previous inputs and reviews in a sibling evidence folder. Existing
hash-bound reviews become stale on any identity/media change; never carry their score
forward. Obtain a fresh independent review on the actual revised files before recording
new hashes. Test create and update paths as well as rejected incomplete updates.

For Gemini3.8, age, vocal gender and stable timbre guide base-voice selection and
actual audition. They cannot be changed with turn style. The derived baseline sends
only confirmed speech pace, accent, register and habits; keep explicit delivery overrides short.

For a requested change to an existing Gemini identity, use [Gemini voice design](../../_shared/gemini-voice-design.md).
Voice Design can create or remix the identity itself; the turn-style limitation above
does not prohibit that separate API. Preserve explicit authorization to apply a new
voice directly; a request to regenerate all samples need not become a three-choice audition.
