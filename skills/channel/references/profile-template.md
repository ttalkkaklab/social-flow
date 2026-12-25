# Channel profile template

Copy this to `data/<slug>/profile.md` and fill in the values. Every section is
required — the storyboard/produce/publish skills parse this structure as written.

```markdown
---
name: <channel display name>
slug: <kebab-slug>
status: active            # active | archived
created: <YYYY-MM-DD>
motion_min_true: off      # off | majority | 0.00~1.00
motion_allowed_kinds: ai-video,recording,stock-video,motion-slide
motion_max_consecutive_stills: off
motion_max_still_seconds: off
motion_require_action: false
generated_video_max: 2    # a ceiling for this channel; the episode's ratio choice (PRODUCTION.mode) plans under it
# max_static_ground_seconds: 8  # optional — one still under its camera move; check-scenes warns past it (default 8)
# html_plate_max: 2             # optional — static plates on `other` beats per episode (default 2; motion slides sit outside)
# video_budget_usd: 10          # optional — generated-video spend per episode the storyboard check compares (default 10)
# hook_video: off               # optional — on requires a video opening; off (default) lets the content choose
shortform_outro: on       # on | off (absent = on)
# length_min_seconds: 35  # optional — narrows the short-form band for this channel
# length_max_seconds: 75  # leave both out and the preset band applies (35–120s on shorts)
---

# <channel display name>

## 1. Identity

- **Topic area**: <one sentence for the range this channel covers — storyboard and
  autoproduce check every new topic against this axis (outside it means confirm or
  discard), so write it narrow enough to filter with.
  "tax savings and year-end settlement for Korean office workers", not "personal finance">
- **Target audience**: <who watches, in what moment — e.g. expat families in Vietnam, scrolling on the commute>
- **Content promise**: <the value every video keeps — e.g. one immediately usable piece of information within 60 seconds>
- **Logo asset**: `data/<slug>/assets/branding/<slug>-logo-master-1024.png` —
  if missing, generate it with /social-flow:branding (per-platform resizes
  `-youtube-800` · `-instagram-320` · `-192` are derived automatically)

## 2. Tone & voice

- **Register**: <polite explanatory (존댓말) | casual punchy (반말) | documentary narration | ...>
- **Narrator personality**: <e.g. a calm news-briefing anchor>
- **TTS voice (fixed — do not change)**:
  - Engine: see `.social-flow/models.json` (`models.speech`) — the profile pins only the
    voice; `gemini` or `elevenlabs` below is whichever that file saved.
  - With gemini → voiceName: `<Gemini voice name or supported custom voice ID>` ·
    model: `<selected Gemini TTS model>`. Keep stable identity settings separate
    from per-line acting. Gemini 3.8 uses turn-level style and inline vocal events.
  - With elevenlabs → voiceId: `<account voice_id, not display name>` ·
    model: `eleven_v4` (the only allowed ElevenLabs speech model) ·
    stability: `<0–1>` · similarity: `<0–1>` · seed: `<optional pinned integer>`.
    Use square-bracket acting tags; v4 does not accept style/speed sliders or SSML.
    outputFormat stays `wav_24000` for assembly.
  - Line performance: store `acting.direction` and optional bare `acting.tags` on
    each spoken line. See [acting prompts](../../produce/references/acting-prompts.md).
  - Target speaking rate: <characters/sec, default 4.5> — the cards.tsv column; the build always
    preserves 1.0x and ignores this target and legacy `ATEMPO_MIN`/`ATEMPO_MAX` settings. The build's REGEN warning uses the
    ship gate's band [3.2, 6.2] ÷ playback factor, not this value
- **Playback speed (the post-build pace pass)**: `1.0` — a profile value cannot authorize
  changing TTS speed. Non-1 synthesis or final playback requires an explicit user request
  for the episode, recorded under produce's `references/tts-speed.md` contract. Assembly
  and the outro always preserve 1.0x. A requested subtitle sidecar is checked at or below
  6.2 characters/s; the default subtitle-free delivery skips that check.

- **Plain-language principle**: use §1's audience knowledge, §2's voice and supplied
  writing samples. Default to adult non-specialists if unspecified. Preserve ordinary
  adult vocabulary and precise terminology. Explain terms unfamiliar to this audience
  on first use; keep familiar terms without redundant glosses. Avoid translationese,
  inflated claims and missing subjects. No universal school-grade limit applies.
  E1~E3 are contextual suggestions, never automatic replacements or P0 defects.
  An explicitly child-focused channel follows its actual audience.

- **Humor** (optional): Preferred comic situations, targets to avoid, and short kept or rejected dialogue samples from this channel's established voice.

- **Banned**: <expressions and subjects this channel doesn't touch>

## 3. Visual theme

The frontmatter motion fields are a machine-checked channel contract. Leave
`motion_min_true: off` when still-led episodes are allowed. A channel that promises moving
scenes sets it to `majority` or a ratio, then narrows `motion_allowed_kinds` as needed:

- `ai-video` — b-roll, motion backgrounds, and video clips
- `recording` — filmed shots and screencast splices
- `stock-video` — a free stock or archive clip with its license record (`visual.source: "stock"`)
- `motion-slide` — authored slides with `slide.motion: true`

`motion_require_action: true` also requires `visual.action` on every qualifying shot. Camera
movement, Ken Burns, caption swaps, and still-image changes never count as true motion.
`generated_video_max` is this channel's ceiling on generated cuts; the episode's ratio choice
(`PRODUCTION.mode`) plans under it and the storyboard shows the projected cost before approval.
`max_static_ground_seconds`, `html_plate_max`, `video_budget_usd` and `hook_video` are the other
keys `check-scenes.js` reads (one line each in the front matter above). `motion_max_consecutive_stills` and
`motion_max_still_seconds` stop long static runs even when the episode clears the ratio.
`length_min_seconds` and `length_max_seconds` narrow the short-form length band for this
channel — `check-scenes.js` and the approval strip then measure the episode against your
band instead of the preset's, and warn outside it. Leave them out and the preset band
applies (short-form 35–120s, of which 35–75s is the recommendation), so a profile written
before the keys existed keeps today's band and needs no migration. Neither key moves the
180s platform cap, which is the one length that fails rather than warns.

The THEME contract of video-template.html — it goes into scenes.js as-is:

```json
{
  "accent": "#5b8cff",
  "accent2": "#a05bff",
  "ink": "#0b1020",
  "brand": "<the brand/channel name shown in the outro>"
}
```

- **Background mood prompt direction**: <the mood description always appended to
  image-generation prompts — e.g. "deep indigo and electric blue color grade,
  cinematic, moody">
- **One world (optional)**: <one place the whole episode is staged in, written as the
  `space.layout` base every shot starts from plus one `light` sentence — e.g. "a vast
  industrial hall in bare concrete, rows of amber work lights high on both walls, one figure
  in a white suit". Leave it blank for a channel whose episodes travel. directing-grammar §6
  rule 15 has the measurement: the reference short that holds attention for 85 s never
  leaves its hall, and every idea in it is a physical object staged there>
- **No letterbox / top-bottom gradient** (owner 2026-08-25): never ask for a
  cinematic letterbox, a lower-third fade, or a darkened bar at the top or bottom.
  The picture fills the frame edge to edge.
- **Required background negatives**: "no text, no logos, no signage, no readable characters,
  face not visible, no flags, no national emblems, no maps, no government buildings"
- **Banned subjects**: <per-channel additions — real people, specific places, etc.>

## 4. Publish platforms

| Platform | Used | Notes |
|---|---|---|
| threads | ✅/❌ | one casual post body with the clean video without burned subtitles as `videoUrl` (needs public HTTPS hosting, 2026-08-19); growth posts may attach one image |
| instagram | ✅/❌ | reels — needs public HTTPS hosting |
| facebook | ✅/❌ | ordinary video post (not a reel) |
| youtube | ✅/❌ | shorts — local upload, 100 uploads/day quota |

- **YouTube subtitle sidecar languages (optional)**: <leave blank unless the user asks
  for separate YouTube caption tracks; then list them, `ko · en · vi` (BCP-47). produce
  writes `subs.<lang>.srt` only on that request and publish uploads them as
  `captionTracks` only when the user requests tracks. The delivered video is
  subtitle-free on every platform>
- **Per-platform signature**: <hashtag set, CTA wording — within the platform's grammar>
- **Public media hosting**: <how to upload publicly over HTTPS for IG/FB — if there
  isn't one, write "undecided" and settle it at publish time. Threads video posts and
  image posts use the same hosting>

## 5. Fact-check policy

- **Research required?**: <required (informational) | skipped (creative, daily life)>
- **Preferred search tools**: naver_search (Korean material first) → WebSearch (general) → serp_* (precise, overseas)
- **Cross-check rule**: time-sensitive values (prices, tax rates, deadlines, effective
  dates) need two or more independent sources; a claim that fails verification stays
  out of the body.

## 6. Intro · outro

- **Intro assets (optional)**: `data/<slug>/assets/intro/<slug>-intro-master.mp4`
  (for trailers and channel introductions) · `<slug>-intro-stinger.mp4` (for splicing, ≤2.5s) ·
  `<slug>-sonic-logo.wav` (the sonic logo — shared across all videos) — generate with /social-flow:intro.
  The default use is **splicing after the main video** (a brand close — a fixed asset made once).
  **Never placed in front of a short-form main video** (the first-3-seconds hook principle — the uses are in intro-playbook.md §1)
- **Short-form outro**: `shortform_outro` in the front matter — `on` (the default when the
  key is absent, and today's behaviour: the shared outro is spliced after the CTA) or `off`
  (the short ends on the CTA's last frame). A profile written before the key existed keeps
  the outro, so no channel under `data/` has to be edited. Short-form only — long-form always
  splices `outro-16x9.mp4`.
- **Wording**: <the brand closing script — e.g. "이런 정보, 매주 올라옵니다. 팔로우하고 이어서 보세요." ("More like this every week. Follow and keep watching.")>
- **Asset path**: `data/<slug>/assets/outro/default.mp4` — with `shortform_outro: on`, if it's
  missing, generate it on the first produce run with build-outro.sh and save it here (don't
  regenerate per topic). With `off` a short-form-only channel needs no file at all, and a file
  already on disk is kept, not deleted.
  When the wording differs per platform, keep `outro/youtube.mp4` and `outro/instagram.mp4`
  and put the ids in the catalog. resolve-asset also finds the old `assets/outro.mp4`.
- **Catalog**: `data/<slug>/assets/catalog.md` — the kind+id table for shared assets.
  The conventions are in `references/assets-catalog-template.md`.

## 7. Operating rules

- **Topic slug rule**: <e.g. YYYYMMDD-keyword | series-name-NN>
- **Series**: <the series names and numbering in use — "none" if there aren't any>

## 8. SNS accounts

The setup-* skills fill this table as each platform gets connected; leave rows you
haven't set up as "—". The status value they write is exactly `✅ API connected`, so
keep that wording when editing by hand. Account identity is always re-derived from
the token's /me at publish time — this table is a record for humans, not a lookup
the tools trust.

| Platform | Account | Account ID | Token issued | Scopes | Status |
|---|---|---|---|---|---|
| threads | <@handle> | <user_id> | <YYYY-MM-DD> | <n> | — |
| instagram | <@handle> | <ig_user_id> | <YYYY-MM-DD> | <n> | — |
| facebook | <page name> | <page_id> | <YYYY-MM-DD> | <n> | — |
| youtube | <channel name> | <channel ID (UC…)> | <YYYY-MM-DD> | <scope list or n> | — |
```

## Gemini TTS voice examples (by tone)

| Tone | voiceName | stylePrompt example |
|---|---|---|
| calm news briefing | Charon | Korean news brief narrator. Calm, informative, steady moderate pace, clear articulation, neutral broadcast tone. |
| warm brand narrator | Sulafat | Korean, warm brand narrator. Inviting, confident, gentle close, moderate pace. |
| bright creator | Leda | Korean, friendly young content creator. Bright but clear, engaging, moderate pace, not overly excited. |
| precise expert | Erinome | Korean, precise professional. Calm, clear, professional, measured moderate pace. |
| approachable practitioner | Achird | Korean, hands-on field practitioner. Friendly, direct, practical, moderate pace. |
| weighty senior | Sadaltager | Korean, authoritative senior advisor. Knowledgeable, deliberate, calm weight, moderate pace. |

- These examples describe legacy Gemini `stylePrompt`. For Gemini 3.8, choose the identity voice first and put concise delivery cues in each turn’s `style`. Assembly preserves the generated pace.
- Use `mcp__social-flow__tts_list_voices source:curated` for the basic 30 voices,
  or `source:library` for the live extended/custom catalog. Follow returned page tokens.

## ElevenLabs voices

The list is account-specific — premade voices, your clones, and whatever you added
from the Voice Library — so there is no table here. List what the key can see and
filter for the language:

```
mcp__social-flow__tts_elevenlabs_voices
  languages: ["ko"]   # optional search, category, gender, accent, nextPageToken
```

When the user requests auditions, generate one representative sentence per candidate:

```
mcp__social-flow__tts_elevenlabs_generate
  text: "<two representative narration sentences>"  voiceId: "<voice_id>"  model: "eleven_v4"
  outputPath: "data/<slug>/assets/scratch"  filename: "voice-test-<name>.wav"
```

- **Korean quality tracks the voice, not the model.** An English-trained premade voice
  reads Korean with an accent; a Korean speaker's voice from the Voice Library (paid
  plans) reads it natively. Judge by ear before pinning.
- Pin the **voice_id** (e.g. `JBFqnCBsd6RMkjVDRZzb`), never the display name — names are
  not unique, the legacy premade set retires 2026-12-31, and accounts created after
  March 2026 don't get it at all (they see a replacement set — list with `category: premade`).
- The Free tier's output is non-commercial and needs attribution; a monetized channel
  needs Starter or above. If the listing call fails with `missing_permissions`, the key
  lacks `voices_read` — take the ID from the Voice Library page instead.

Use v4 square-bracket audio tags for performance, for example `[reassuring]` or
`[whispering]`. Keep tags out of subtitles. See the acting-prompt reference above.
