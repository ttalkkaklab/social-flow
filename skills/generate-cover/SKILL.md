---
name: generate-cover
description: >
  Writes and compares video titles and thumbnails, stopping before publishing. Use for "썸네일 만들어", "커버 만들어", "make a thumbnail", "improve thumbnail CTR", or when produce, autoproduce or publish reaches the cover.
argument-hint: "[episode-or-storyboard-path]"
allowed-tools: ["mcp__social-flow__youtube_topic_scout", "mcp__plugin_social-flow_social-flow__youtube_topic_scout", "mcp__social-flow__episode_packaging", "mcp__plugin_social-flow_social-flow__episode_packaging", "Read", "Bash", "mcp__social-flow__episode_cover", "mcp__plugin_social-flow_social-flow__episode_cover", "mcp__social-flow__storyboard_read", "mcp__plugin_social-flow_social-flow__storyboard_read", "mcp__social-flow__image_plan", "mcp__plugin_social-flow_social-flow__image_plan", "mcp__social-flow__image_execute", "mcp__plugin_social-flow_social-flow__image_execute", "mcp__social-flow__image_status", "mcp__plugin_social-flow_social-flow__image_status", "mcp__social-flow__astra_genai_jobs", "mcp__plugin_social-flow_social-flow__astra_genai_jobs"]
---

# Generate Cover

Use the [title and thumbnail workflow](references/title-pairs.md) from brief through local selection. Compare the click stimulus before revealing the explanation.

Design for the surface where a viewer chooses the video. On YouTube Home and Suggested,
give a first-time viewer a reason to click. In Search, make the subject or result recognizable
beside the title. For Shorts, Reels and TikTok, design the still for discovery grids or search.
The autoplay feed starts with the moving shot. See the
[thumbnail research](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-11-18-thumbnail-best-practices/reports/SNS%20%ED%94%8C%EB%9E%AB%ED%8F%BC%EB%B3%84%20%EC%8D%B8%EB%84%A4%EC%9D%BC%20%EB%B2%A0%EC%8A%A4%ED%8A%B8%20%ED%94%84%EB%9E%99%ED%8B%B0%EC%8A%A4.md).

Thumbnail CTR measures viewing after a counted impression. For Shorts feed openings, use
stayed-to-watch and subsequent retention. Compare the same surface and audience when channel
data exists. A local preview cannot predict a percentage.
[YouTube thumbnail and title guidance](https://support.google.com/youtube/answer/12340300) ·
[Shorts metrics](https://support.google.com/youtube/answer/12220281).

Run it after the shots have start images (production step 7) or clips, and before publishing.
On long-form, the opening plan (`STORY.opening.title`/`thumbnail`, [opening by format](../storyboard/references/opening-by-format.md))
decided the packaging first; `episode_cover read` shows that plan, and the cover carries it out.

## 1. Choose the moment

Start with `episode_cover read`. A numbered episode returns `plan.headline`, `plan.type`
and `plan.thumbnailCue`. Use the [type's thumbnail direction](../storyboard/references/storyboard-template.md#numbered-episode-titles)
to pick an actual shot and complementary words. Explain in `decision.reason` how that
moment carries the selected type. Follow the channel's series layout. Omit episode
numbers from the visible cover, including numbers inherited from an earlier template.
When the board changes, `changed: ["titlePlan"]` calls for a new cover decision before rendering.

Read the board with `storyboard_read`. Inspect candidate frames in context and at tile size.
Pick the moment that gives the intended viewer the clearest reason to choose this episode.
Check the later shot or line that delivers what the still and title promise. Record the
viewer, discovery surface, visual cue and payoff in the existing `decision.reason`.

- **Story and drama:** one or two people at the moment of a decision or a threat. The face shows
  the shot's `shot_characters` expression; do not reach for a surprised face by default.
- **Claim-led (explainer, review, ad):** the proof shot (`sequence.payoff`, [episode anticipation](../storyboard/references/episode-anticipation.md)).
- **Tutorial or product:** the result or the product, large.
- **Music and dance:** choose the visual that carries the lyric, formation or change of role.
  For example, a father looking back at his child can promise the later shot of the grown
  daughter turning back for him. A performance cover for the same song could show the singer
  beginning its recognizable line. Pick for the audience and title.

Write in `reason` what happens there and in which scene. The source is a frame of the shot's
accepted clip or the finished video (`kind:"frame"`) once video exists; before that, the shot's
start image (`kind:"shot"`). An MSR start image is only a background reference, so prefer its
clip frame. If the proof shot is an HTML slide, its own type would sit under the copy: use no
copy, or a frame before the slide's type appears. Set `focus` on the subject (0–1 from the
left and top). Use the default focus crop for an expression or detail. When a portrait crop
would cut off a dance partner, the formation or the space between two people, set
`decision.layout: "wide-in-portrait"` on a landscape source. The renderer fits the whole
shot across the portrait canvas and centers optional copy directly above the picture.
The narrow landscape preview may cut off that line. If that surface matters, choose a frame
that explains itself there or use a focus crop with the hook inside the shared area.

A channel can register its official layouts in `assets/branding/cover-templates.json`:

```json
{
  "youtube-long-16x9": "right-headline",
  "shorts-9x16": "stacked-headline"
}
```

`episode_cover read` reports the channel choice. The next `set` saves it in the decision.
For the 1920×1080 right headline, frame the subject on the left and leave room on the
right for the white copy and yellow emphasis. For the [1080×1920 stacked headline](references/stacked-headline.html), leave
space above the subject for a white lead and a larger yellow phrase. Put the full headline in
`copy.text` and repeat its closing phrase in `copy.emphasis`. The lower line uses `copy.caption` or the unnumbered
`titlePlan.headline`. Check the yellow phrase in the square crop and the full design
in 9:16. An explicit wide-in-portrait layout keeps its own composition.

## 2. Write the copy

In the episode language (`STORY.language`); the tool draws it with a bundled font and refuses
text no bundled font covers (`cover_font_missing`). Try one line of everyday words about a
specific person, action or result. Let the viewer understand the subject and wonder about a
consequence the episode shows. The title can carry searchable names while the cover adds the
human detail. If the picture already does both jobs, use `copy: null`. News headline experiments
support testing simple language and moderate disclosure. They establish no music or Shorts CTR lift.
[Readability experiments](https://pmc.ncbi.nlm.nih.gov/articles/PMC11152133/) ·
[Headline concreteness experiments](https://pubmed.ncbi.nlm.nih.gov/39762307/).

The copy-length warnings use 2–4 words on long-form and 1–3 on short-form (Japanese and Chinese:
12 and 8 characters as upper guides). Follow the channel's chosen layout. For a full-bleed
cover with an established top headline, use `copy.placement: "top-center"` and inspect the
grid crop. In the wide layout the line sits above the picture. `emphasis` colours one part.
In a Korean choice experiment viewers preferred lettered thumbnails. An observational study
of Arabic-language vlogs associated extensive text and collages with lower CTR. Judge the
actual amount of text on the intended tile.
[Korean viewer study](https://www.mdpi.com/0718-1876/20/3/197) ·
[YouTube Studio CTR study](https://www.dbpia.co.kr/journal/detail?nodeId=T17291200).

## 3. Set, render, look

`episode_cover action:"set"` with the decision, then `action:"render"`. Open the preview sheet
(`output/cover/previews/*-sheet.png`) and the main file with Read and look: the phone tile, the
3:4 grid, the 1:1 feed crop and the centre 16:9 slice on short-form; the 160×90 tile on
long-form. Pass the warnings on as they are (`cover_copy_small`, `cover_copy_low_contrast`,
`cover_copy_outside_core`, `cover_focus_outside_core`, `cover_copy_badge`,
`cover_copy_repeats_title`, `cover_source_small`); whether to change the moment, focus or copy
is the author's call, and none of them stops the work.

For a main cover with copy, open `*-copy-comparison.png`: left is the same crop without
added words, right is the lettered tile. Read it beside the real title. If the headline
obscures the action, repeats the title or disappears in the target crop, revise the frame,
layout or copy and render the chosen version. An older render can be rendered again for
this preview. Deliver the selected cover with the reason for choosing it.

For a requested long-form thumbnail test, hold the title fixed and vary one thing.
For example, `variants: [{ "copy": null }]` compares a lettered main with its unlettered
counterpart, preserving source and focus. Up to two alternatives are supported. YouTube's
concurrent test uses watch-time share and can finish without a winner. Report CTR by traffic
source alongside watch time when results exist. The local comparison also works on portrait
covers; Shorts do not support the native test.
[YouTube A/B testing](https://support.google.com/youtube/answer/16391400).

When the user wants the full picture behind text they have already placed, keep the saved
shot, copy and text position. In the affected cover layout, fit the picture to the canvas
and remove the panel or mask that hides it. Render again and compare the four edges with
the source and the text bounds with the previous render. Open the storyboard library to
check the thumbnail at its displayed size.

## 4. When the picture is the wrong shape

Only when no shot fits the canvas (a 16:9 thumbnail from 9:16 pictures, say): plan a text-free
extension with `image_plan` (operation `edit`, `assetId: "cover-bg"`, an English prompt that
says no text, letters, logo or watermark), get the user's spending authorization,
`image_execute`, then `set` with `source: {kind:"image", requestId}`. Unattended runs stay
inside the authorization they already have; without it they keep the shot and its
`cover_source_small` or crop warning.

## 5. Hand over to publishing

`episode_cover read` gives each platform's file in `publish` (and `stale: true` when the
decision, source or template changed since the render: render again, it is free). For YouTube, a selected episode_packaging handoff takes precedence. The legacy publish
skill uses them: YouTube `thumbnailFilePath`, Instagram `coverUrl` (host the file with the
video), Facebook `thumbnailFilePath`, TikTok's Studio upload while the post is private,
nothing on Threads. Platform values nobody has measured yet are listed under `unverified`; the
values live in `skills/platform-guide/references/formats.js` (`cover`).
