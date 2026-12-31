---
name: channel
description: >
  Creates channel profiles and reusable character sheets; stops before episodes. Use
  when the user asks to "채널 만들어", "채널 추가", "채널 목록", "프로파일 수정", "add a channel", "set up a
  content channel", "캐릭터 만들어", "캐릭터 시트 수정", or wants to create or update the channel directory under data/. For full workspace defaults (SNS, genre, style, video ratio) use project-init. Writes
  data/[slug]/profile.md — target audience, tone, pinned voice IDs, visual theme, target
  platforms, fact-check policy — the identity file every storyboard, produce and publish
  run opens first; engines, SNS targets, visual style and ratio live in .social-flow/models.json.
argument-hint: "[add|list|update|serve|character] [channel-name]"
allowed-tools: ["mcp__social-flow__flow_session", "mcp__plugin_social-flow_social-flow__flow_session", "mcp__social-flow__blender_scene_build", "mcp__plugin_social-flow_social-flow__blender_scene_build", "mcp__social-flow__location_manage", "mcp__plugin_social-flow_social-flow__location_manage", "mcp__social-flow__production_workflow", "mcp__plugin_social-flow_social-flow__production_workflow", "mcp__social-flow__tts_gemini_38", "mcp__plugin_social-flow_social-flow__tts_gemini_38", "mcp__social-flow__tts_voice_design", "mcp__plugin_social-flow_social-flow__tts_voice_design", "Read", "Write", "Edit", "Glob", "Bash", "AskUserQuestion", "mcp__social-flow__stt_local_transcribe", "mcp__plugin_social-flow_social-flow__stt_local_transcribe", "mcp__social-flow__character_manage", "mcp__social-flow__character_panel", "mcp__plugin_social-flow_social-flow__character_manage", "mcp__plugin_social-flow_social-flow__character_panel", "mcp__social-flow__character_proportion", "mcp__plugin_social-flow_social-flow__character_proportion", "mcp__social-flow__character_voice_audition", "mcp__plugin_social-flow_social-flow__character_voice_audition", "mcp__social-flow__tts_list_voices", "mcp__plugin_social-flow_social-flow__tts_list_voices", "mcp__social-flow__tts_elevenlabs_voices", "mcp__plugin_social-flow_social-flow__tts_elevenlabs_voices", "mcp__social-flow__tts_elevenlabs_generate", "mcp__plugin_social-flow_social-flow__tts_elevenlabs_generate", "mcp__social-flow__astra_genai_catalog", "mcp__plugin_social-flow_social-flow__astra_genai_catalog"]
---

On Flow-bound channels including Isekai Minimap, sync every new or revised character sheet to the channel's Google Flow project at registration, even before casting or when rendering with GenAI. Check the full sheet roster when asked for all characters. For sheet registration, use a dedicated registration board in the same channel. Include every target owner in its cast, even before their first episode. Keep production boards and their voice pins intact. The episode's `pendingCharacters` and `pendingVoices` can omit unused characters and silent roles. Use `flow_session sheets` → `sync {sheets:true}` → `character` for each visible identity and [Flow voice sync](../_shared/flow-voice.md) for every voice, including voice-only roles. Report visual and voice results separately. Leave missing links pending.

For two-image Flow registration, save the approved full-length front, side and rear views side by side in `flow-turnaround.png` in the character folder. Record its basename in `file`, its SHA-256 in `sha256` and the current panel digests in `face`, `front`, `side` and `back` in the adjacent `flow-turnaround.json`. Leave out the side view and its digest when the sheet has no side panel. Rebuild and review the sheet if any source changes.

For reliable head-to-body and head-to-shoulder proportions across outfit previews and shots, register each character's approved face-and-body baseline references (`full_body` with `showsFaceAndBody: true`, plus optional `upper_body` / `three_quarter_body` / `outfit_preview` views) with `character_proportion action:"register_baseline"`. Plan new outfit previews with `character_proportion action:"plan_outfit_preview"` so the approved baseline, face panel, body build panel and garment references stay paired, then review every generated or imported outfit preview with `character_proportion action:"review"` before reusing it. Sheets own the face and build. Once a clip is selected, the clothing of later shots comes from an approved frame of it (`approve_outfit_frame`), as described in [shot images](../generate-cut-images/SKILL.md).

Before any Google Flow work on an episode — including shot image generation, shot sync, drafts, video generation, batches, or direct editor prompting — call `flow_session` with `action: "sheets"` and an absolute episode directory. It combines the channel's face, outfit and shared background views with the episode's location and prop sheets and lists every unregistered non-`voiceOnly` episode character under `pendingCharacters`. Register every non-`voiceOnly` episode character in the bound Flow project first (`sync {sheets: true}` → `character`) until `pendingCharacters` is empty, and sync the shot's background views and props before generation. Check the remote IDs against the current sheet revisions. Reuse the same character for an off-camera line and verify its assigned Flow voice. Keep pinned voice samples local. For the registration and generation steps, follow [Google Flow with Ego Lite](../generate-cut-videos/SKILL.md#google-flow-with-ego-lite). Do not change the channel's saved video route.

When preparing sheets for Blender staging, register a reusable model for each
visible recurring character with `location_manage sheet_asset`. Match the sheet's
height, width and recognizable outline, then keep its version beside the panels.
Use [sheet staging](../storyboard/references/sheet-staging.md) for the tool inputs,
custom rigs and grips. Voice-only cast need no spatial model.

Follow [production order](../_shared/production-workflow.md). Project setup precedes
all episode work. Complete each artifact stage before the next; pending media cannot
complete a visual stage. Preserve actual spending authorization.

**Automatic execution policy:** Read [automation guidance](../_shared/automation-guidance.md) first. Creative rules and review findings guide improvements; scores, review/hash/freeze records, CTA choices and intermediate approval steps do not block authorized work. Preserve actual external-action authorization and stop at the artifact the user requested. This policy supersedes older quality-gate wording below.


**HITL records:** Keep channel answers in profile.md. Preserve actual provenance in local files and reuse existing authorization. This adds no approval gate.


# Channel management — data/[channel]/profile.md

For an entire project setup use [project-init](../project-init/SKILL.md), which
collects shared preferences and creates this layout with `project_manage`. A
channel-only request still follows this skill without forcing full project setup.
When project-init authors a new profile, use the choices already collected there,
especially the speech engine and target platforms; do not ask them again.

A channel is the top-level unit of the social-flow pipeline — one **content channel
(brand)** the user runs maps to one directory under `data/`, and its output gets
published to accounts on multiple SNS platforms (Threads·Instagram·Facebook·YouTube).
Each channel has a `data/<slug>/` directory and a `profile.md` (the channel profile);
every storyboard/production/publish run that follows **loads this profile as its
first step** and inherits tone, voice, theme, platforms, and verification policy.

```
data/
└── <channel slug>/
    ├── profile.md             # channel profile (SoT)
    ├── assets/                # channel-shared assets — catalog.md + branding/ intro/ outro/ …
    ├── growth/                # growth-loop state
    └── episodes/<topic slug>/ # episodes (created by the storyboard skill)
```

`data/README.md` and `references/assets-catalog-template.md` are the source of
truth for the `assets/` kind slots and catalog conventions. Keep only what gets
reused in two or more episodes; single-episode artifacts go in the topic's `.work/`.

## Argument parsing

`[add|list|update|serve|character] [channel-name]`

- `add <name>` — create a new channel (procedure below)
- `list` — Glob for `data/*/profile.md` and report channel, description, and publish platforms as a table
- `update <name>` — read the existing profile.md and edit only the fields the user specifies
- `character <channel> <id>` — create or update the reusable character with `character_manage` following [character-identity.md](references/character-identity.md): the basics (name, gender, species, age, role, summary, height) are required arguments and every other field is optional. Read the existing identity first and pass only the optional fields that change. The tool exports the sheets; run `--check` after changes.
- `serve` — open the channel browser in the browser (procedure below)
- With no argument, show the current state via `list`, then ask what to do next

## add procedure

1. **Pick the slug** — convert the channel name to a kebab-case English slug and
   propose it (e.g. "베트남 생활" ("Vietnam life") → `vn-life`). It's used in
   directories and paths, so avoid Korean slugs.
   If it already exists, stop and point to update.

2. **Collect the core info** — confirm the following with AskUserQuestion (at most
   4 at a time; don't re-ask anything the user already gave):
   - Target audience (who watches, and in what moment)
   - Tone (polite explanatory (존댓말) / casual punchy (반말) / documentary
     narration, etc.) — the register decided here is the source of truth for every
     output that follows. The style check doesn't change this register; it only
     strips AI tells (platform-guide `references/korean-style.md`)
   - Publish platforms (threads / instagram / facebook / youtube)
   - Fact-check policy (informational=research required / creative·daily-life=skip)

3. **Set up voices.** During channel setup or project-init, leave new character voices
   pending. For bound channels follow [Flow voice sync](../_shared/flow-voice.md)
   for every sample. On unbound channels generate the first
   sample with ElevenLabs `eleven_v4`, even when the project's episode speech uses
   another engine or is disabled. Look up the account's voices with
   `tts_elevenlabs_voices` and choose one for the character's language, age and
   delivery. Call `character_voice_audition` with one candidate and a natural line.
   It sets the voice and sample together. For a requested comparison, generate
   three voices reading the same line and pin the user's choice. If ElevenLabs is
   unavailable, leave the sample pending and report the cause. Keep existing voice
   pins during unrelated edits. Use [acting prompts](../produce/references/acting-prompts.md)
   for line-specific delivery.

4. **Fix the visual theme** — propose colors that fit the THEME contract of
   `video-template.html` (accent/accent2/ink/brand). The default is dark cinematic
   (ink navy + blue→violet gradient); channel personality comes from the accent
   color and the background mood prompt.

5. **Create profile.md** — copy `references/profile-template.md` and fill it with
   the collected values. Leave no section empty — for unknown values, ask the user
   or use a well-grounded default and mark it `(default)`.

   **Settle the motion contract as part of the visual theme** — whether the channel permits
   still-led episodes, which true-motion kinds count, the longest permitted still run, whether
   each moving shot needs a visible `action`, and the paid generated-video cap. Keep the
   template's `off` defaults only when the channel made no motion promise. Ken Burns, caption
   changes and swapping still images never count as true motion.

   **Two more front-matter choices sit next to it.** `shortform_outro` is `on` unless the
   channel deliberately ends its shorts on the CTA's last frame, and `length_min_seconds` /
   `length_max_seconds` narrow the short-form band. Leave the length keys out unless the
   channel has a reason to hold a tighter band — omitted, the format's own band applies.

   **Channel copy (description·bio) is outgoing copy** — the setup skills upload
   this text as the platform bio verbatim. After writing it, run check-style
   (`--surface screen`) and use its findings as suggestions. On the user's request, or
   when a line reads off and you want an independent read, delegate to the
   growth-post-reviewer agent as a `standalone` surface and fold the useful findings
   into the copy with the user; a score decides nothing here.

   **Shared-asset catalog** — copy `data/<slug>/assets/catalog.md` from
   `references/assets-catalog-template.md`. Don't create empty kind folders.
   When branding·intro·outro install finalized assets, they add rows via
   `references/resolve-asset.py --ensure`.

   Create the episode slot `data/<slug>/episodes/`. Topic directories are opened
   under it by storyboard.

6. **Point to the SNS token directory** — publishing credentials live in the
   per-channel directory `~/.config/social-flow/<slug>/` (same slug as data/<slug>
   — the publish tools' `channel` argument points at this directory. When a
   channel is specified there is no fallback to default tokens):

   ```bash
   mkdir -p ~/.config/social-flow/<slug> && chmod 700 ~/.config/social-flow/<slug>
   ```

   For token issuance and file conventions, point to the publish skill's
   `references/token-setup.md`, and after setup have the user confirm the accounts
   to publish to via `sns_account_check` (channel=<slug>).
   If accounts must be opened from scratch, point to the per-platform setup skills
   — they run account opening, branding, and API token issuance together with the
   user via ego lite:
   `/social-flow:setup-threads <channel>` · `/social-flow:setup-instagram <channel>` ·
   `/social-flow:setup-youtube <channel>`.
   Storyboarding and production work without tokens — they only need to be ready
   by publish time.

7. **Report** — show the full generated profile.md and point to the next steps:
   if there's no profile image (logo) yet, first `/social-flow:branding <channel>`
   (4 candidates → HITL direction pick → review on request); once the logo
   is fixed, optionally `/social-flow:intro <channel>` (a channel intro video
   where the character acts — 4 concepts HITL → generation with the saved video model), then pick a
   market-validated topic with `/social-flow:topic-scout <channel>` and go to
   `/social-flow:storyboard <channel> <topic>`.

## update procedure

1. Read `data/<slug>/profile.md` (if missing, show the list and re-confirm).
2. Edit only the fields the user specifies — in particular, **warn on TTS voice
   and THEME color changes**: they clash with the tone of already-published
   videos, and the channel-shared outro (`assets/outro/`) must be rebuilt too.
   **Warn on `shortform_outro` and the length band for a different reason** — they change
   what gets made from here on. Flipping `shortform_outro` to `off` drops the spliced tail
   from every future short (the outro file stays on disk; it just stops being used), and
   narrowing `length_min_seconds` / `length_max_seconds` moves what the length check
   measures against, so a board that drew no flag last week comes back flagged today
   (`check-scenes.js` and the approval strip warn outside the band; only the 180s platform
   cap fails). Neither touches an episode that is already built.
   If the channel copy (description·bio) changed, run the same optional check as add
   step 5 again (style diagnostics as suggestions; a reviewer read on request).
3. Report before/after as a table.

## serve procedure

`references/serve.js` serves the offline library over HTTP on this machine. The root
lists channels; each channel has **Storyboards · Characters** in the left nav. The current
library follows the static layout described below.

The previous browser remains at `/legacy`. Its storyboard list is a card per episode —
cover (the first scene's image as scenes.js names it), title, frontmatter status, the stage
`episode-state.js` derives, format, image count and blockers — grouped by playlist tabs:
All · one tab per distinct `series:` frontmatter line (the same line pundago's site reads;
a ` (n/m)` tail becomes the card's episode marker) · Unlisted for episodes without
one. The legacy browser at `/legacy` opens the episode's own `storyboard.html` in place (it only references
`./scenes.js`, `images/` and `../../../assets/characters/…`, so it renders the same as
from file://). The character list shows every panel image in
`assets/characters/<id>/` and the catalog note; the detail page renders `identity.md`,
swaps the main panel from thumbnails, and plays `voice.wav`.

**Legacy panels come back face → front → side → back** — the order the reference set goes into a
generation call (`../produce/references/video-model-selection.md` §The character panels), so the card
thumbnail and the detail page's opening panel are both the face. Naming isn't uniform
across channels, so the rank is read off the filename: `face`/`head` is the face,
`side` is the side, `back`/`rear` is the rear, everything else (`body`, `front`, `real`, `three-quarter`)
is a front view. Within one rank the shorter name wins — a variant earns its length from
a suffix, so `head-closeup.png` leads `head-closeup-pre-led.png` and a card shows the
canonical panel rather than an old take.

```bash
node "$CLAUDE_PLUGIN_ROOT/skills/channel/references/serve.js" data --open     # http://127.0.0.1:8390/
node "$CLAUDE_PLUGIN_ROOT/skills/channel/references/serve.js" data --port 8400
```

1. Run it **in the background** (`run_in_background`) so the session stays free, then
   hand the URL to the user. If the port is taken, pass `--port`.
2. The home page exports the offline library for every channel. Opening a generated
   index refreshes that channel; ordinary media requests only read files. `/legacy`
   retains the previous API browser. A conflicting hand-authored index is reported.
3. It binds `127.0.0.1` on purpose. `data/` holds research notes, growth state and
   `.work/` intermediates, so `--host 0.0.0.0` (other machines, a cloudflared tunnel) is
   the user's call, never a default. Path segments starting with `.` are never served.
4. Stop it when the user is done (`pkill -f references/serve.js`) — a listener left
   behind is one more process the next session has to notice.

## Local review HTML (required after character edits)

For every new or updated character, follow [character-identity.md](references/character-identity.md). Required: the basics, the four sheet panels (face, front, side and back) and the selected voice below; every other identity field is optional.
For dramatic characters, apply [character depth](../storyboard/references/character-depth.md)
when filling existing personality, relationship and acting fields. Name tendencies in traits, then
connect them to choices and costs in flaw, fear and relationships. Preserve existing canon and keep
episode-specific pressure separate from the shared identity; no extra JSON keys are required.

Export the bundled sheet before any episode candidates or scene images, including drafts with pending media. Make each panel (`face`, `front`, `side`, `back`) with `character_panel`; it follows the [panel specifications](references/character-panels.md) for purpose, canvas ratio and subject size, builds the prompt from the identity and reports which views remain missing. When adding or revising `side` on a Flow-bound channel, rebuild and review `flow-turnaround.png` and resync the character in Flow. Before drawing outfit previews or other character-derived pictures, check all four panels and ask the user if one is missing. Never hand-author the review HTML.

Use a fitted T-shirt and short mid-thigh shorts for the front and matching side and back
when the character can wear them. Keep the usual scene clothes in `physical.outfit`.
Pass `wardrobe:"character"` for an integral costume or a specific outfit requested for the sheet.

On bound channels use [Flow voice sync](../_shared/flow-voice.md). The sheet reads its
verified `flow-voice.json` and each episode keeps its own pin. Skip the standalone
audition steps below.

On unbound channels each confirmed character sheet includes its selected `tts` in the identity JSON.
Before the voice audition (requested character work), the draft keeps `tts: null`; do not
substitute the following example as a confirmed voice. After selection, the block includes:

```json
{"tts":{"engine":"elevenlabs","model":"eleven_v4","voiceId":"VOICE_ID_FROM_LOOKUP","language":"ko","speed":1}}
```

This is an example, not a default for the cast. Choose and pin each character's
voice; include model/stylePrompt when the engine uses them. Silent characters still
need a voice configuration for reuse. Narrator settings do not substitute for a
character voice. Copy this exact `tts` into `SB_DOC.characters`.
Keep dialogue speaker IDs attached to their characters; voice settings alone do not
author dialogue or lip sync. Missing or invalid settings produce content diagnostics and
prevent the sheet from displaying a review pass; template freshness is checked separately. Existing sheets need migration,
not an invented voice.

For a new character, generate `voice.wav` from a short line in the character's
language with the selected ElevenLabs voice. For a requested retake, use the pinned configuration. Save
`sample.txt`, the generation request/result and the WAV SHA-256 next to the sheet.
A failed or unavailable engine means the voice is pending, not ready. Do not silently
substitute the channel narrator, another engine or a stock sample. Reuse an existing
sample only when its text, voice settings and hash still match.
When the user requests speech accuracy, run `stt_local_transcribe` without supplying
the expected text as context, compare the transcript with `sample.txt`, and save the
transcript, normalization method and character error rate. Fix omissions or incorrect
words and rerun the check. Transcription checks wording; it does not establish acting,
timbre or pronunciation quality. Report those limits and never invent a listening pass.
A voice setting alone does not prove that the generated sample speaks correctly.

After creating or updating character identity, panels or voice, run:

```bash
node "$CLAUDE_PLUGIN_ROOT/skills/channel/references/review-library.js" "data/<channel>"
node "$CLAUDE_PLUGIN_ROOT/skills/channel/references/review-library.js" "data/<channel>" --check
```

Deliver `data/<channel>/assets/characters/index.html` for the complete cast and
`assets/characters/<id>/index.html` for each sheet. They open directly with file://;
no HTTP server is needed. Each sheet shows the required basics, four
image slots (face, front/body, side, back), optional extras, voice.wav and the
specification cards for the optional fields that are present. Keep `identity.md` and media as the source; do not edit
exported HTML. Named voice/appearance/role fields are read from identity.md.

Optional `review.json` exposes independent review separately from image availability:
Keep changing scores, thresholds and pending/passed state in this record, not in
`identity.md`. The identity document defines the character; duplicate status prose
can contradict a later review or user threshold change and invalidate its input hash.
`score` (0–100), `iteration` (positive integer), `critical` (nonnegative integer),
and `inputHashes` mapping `identity.md` and the registered panel files (face, front, side when present, and back) to their reviewed
SHA-256 values. Include `voice.wav`, `sample.txt` and `voice-accuracy.json` whenever
present; adding, removing or changing one invalidates the review. Record what the
review actually assessed and any listening limitations. Optional `threshold` (integer 1–100, legacy default 95) records the
user's chosen passing score; do not lower it without their instruction. Write only
an actual review result. A score at or above that threshold with zero critical
defects displays a pass only while all reviewed hashes match. Changed inputs
display a request for re-review; missing/invalid records display draft status.

The same export updates `storyboards/index.html` and
`storyboards/<episode>/index.html`. The latter uses the canonical storyboard
renderer and relative references to `episodes/<episode>/storyboard/`; it never
moves production data or duplicates media. Re-export after changes, including
SB_DOC edits, and run --check before delivery. Hand-authored index.html files and
output symlinks are refused, never overwritten. Keep the channel folder together
when copying it to another machine. Design source and limits:
[local-review-design.md](references/local-review-design.md).


## Rules

- **profile.md is the SoT for identity, tone, theme and pinned voice IDs** — don't keep
  them in session memory or other files. Engines, SNS targets, visual style and video
  ratio live in `.social-flow/models.json` (project-init). The storyboard/produce/publish
  skills read both first.
- **Platform signatures stay within platform grammar** — define hashtags·CTA
  within the platform-guide skill's playbook limits (Threads hashtags ≤1,
  YouTube 3~5, etc.).
- Channel deletion is not provided — the directory holds publish history, so
  deleting is irreversible. If the user wants it, point to adding
  `status: archived` at the top of profile.md.

## Additional Resources

### Reference Files

- **`references/profile-template.md`** — standard profile.md template (section structure, THEME contract, voice examples)
- **`references/assets-catalog-template.md`** — `assets/catalog.md` starter (kind+id table)
- **`references/resolve-asset.py`** — resolve shared assets via catalog + well-known paths (`--ensure` adds a row, `--selftest`)
- **`references/review-library.js`** — exports offline character sheets, both indexes and episode review pages; `--check` detects stale output
- **`references/serve.js`** — the channel browser over HTTP: `/api/channels`, `/api/channels/<slug>/storyboards`, `/api/channels/<slug>/characters[/<id>]`, and `/files/<slug>/…` static from `data/` (dot segments refused, Range for audio/video). Zero dependencies, `--selftest`

## Character voice age and identity changes

For a bound channel use [Flow voice sync](../_shared/flow-voice.md). Otherwise, for a new sheet or an ElevenLabs recast, match the intended age and timbre using
`tts_elevenlabs_voices`. For an existing Gemini voice, follow
[Gemini voice design](../_shared/gemini-voice-design.md). Route sample-only edits
to the character identity and sheet; do not rebuild episode media unless requested.
Do not claim an age correction after changing only turn style with the same voice ID.
