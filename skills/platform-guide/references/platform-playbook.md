# Platform playbook (SoT)

> **Freshness** — verified 2026-08-19 · source: the platforms' own published limits plus what
> our accounts actually accepted · recheck every 90 days, and immediately when a publish call
> starts failing on a limit. The §6 title and description contract was researched 2026-09-03
> (YouTube Help · Google's clickbait policy post · two peer-reviewed headline studies). §3's
> style rules were re-measured 2026-09-19 against 61 popular posts by other people, Meta's
> ranking card and two third-party datasets ([threads post styles study](https://github.com/ttalkkaklab/social-flow/tree/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-09-19-threads-post-styles)).

Generalized from rules field-tested in fect-persona publish-social·make-reels
operations. produce's per-platform text authoring, publish's approval review,
and content-reviewer's rubric all take this document as their baseline.

## Contents

- [§1 Platform decision tree](#1-platform-decision-tree)
- [§2 Three-way style split (inheritance)](#2-three-way-style-split-inheritance)
- [§3 Threads](#3-threads)
- [§4 Instagram](#4-instagram)
- [§5 Facebook](#5-facebook)
- [§6 YouTube Shorts](#6-youtube-shorts)
- [§7 Video specs (same as the produce contract)](#7-video-specs-same-as-the-produce-contract)
- [§8 Anti-pattern checklist (self-check before the approval gate)](#8-anti-pattern-checklist-self-check-before-the-approval-gate)

## §1 Platform decision tree

Material selection: ① pass at least 1 of the three tests (new information ·
emotional pull · timeliness)
② reader stake — answer in one line: **"who reads this post, and what will they
be able to decide within 60 seconds?"** If the answer only works when our tool
or pipeline name is in it, change the material (same axis as the §8 checklist —
the axis that split reach 7.6× between same-age posts in our field data).
What you hang at the door (title · cover · first line) is **the problem the
person already feels, not a method or a tool**. "노션으로 할 일 관리하는 법"
("how to manage todos with Notion") only pulls in Notion users; "하루가 늘
피곤한 이유" ("why you're always tired") addresses everyone who is tired. The
solution comes in the body. Opening with a method name — even with the tool name
removed — keeps a first-time viewer from reading it as their own problem.
Which stimulus you use to hang that problem is **one of the four opening
strategies — fear · empathy · curiosity · showing the ending first** (exactly
one per episode, storyboard scenes-schema §four opening strategies).
For a video episode the storyboard cover's `hookType` has already picked it, so
the platform title and first line carry that strategy through — if the cover
opened on fear but the YouTube title explains a method, the thumbnail/title
expectation and the first 30 seconds fall out of step. Continuity applies to
the stimulus, not to the outcome — playbook §2 governs the title and
description whatever the cover's hookType is. A story-first board records its opening
plan as `STORY.opening` ([opening by format](../../storyboard/references/opening-by-format.md#5-platforms)):
every title, caption, cover and first line carries its `promise` in the platform's own
words, a long-form title and thumbnail are the ones recorded there, and none promises
more than the episode pays. Fear speaks in
tell-them-what-they-lose terms, and the threat is either grounded in evidence or
cushioned with possibility phrasing ("~일 수도", "might be").
③ platform fit — IG must answer "who saves this" (checklists · figures · chart
material — informational material earns a save only when the action steps are
short and simple enough to follow right after watching. Don't apply this bar to
confession/observation posts — our top post by field data had no action steps at
all), FB wants evidence density, Threads must compress into a one-line
observation
④ the material has passed fact verification (items cleared in research.md).

When unsure, start with Threads — lightest, cheapest to fail.

## §2 Three-way style split (inheritance)

- **FB = article register as-is** — subheading structure + case-collecting
  closer ("여러분은 어떻게 하고 계신가요?", "how do you all handle this?").
  Don't skimp on evidence, clauses, figures.
- **IG caption = only the hook extracted from the article register** — finish
  the hook inside the first 125 characters (everything before the fold), then
  context; a save/share prompt is optional and earns its line only when the
  material is something to come back to. Links in captions aren't clickable —
  the link goes in a comment.
- **Threads = spoken register** — casual speech, short by default; a closing
  question when the post is written for conversation, a line that still leaves
  the reader something when it is written to travel (§3 decides the intent, the
  length and the type; short is the default, not the rule). Don't spend the whole
  hook (say everything and there's no reason to click). Hashtags ≤1. Video
  episodes carry no cover image — **the video rides on the post itself** (§3).

### Plain-language principle (all platforms · all surfaces)

Use the channel audience's knowledge and voice (korean-style §Eye level), with no
universal school-grade target. Preserve natural adult wording and exact terms.
No unexplained jargon, no translationese, no over-compressed sentences missing
their subject. Field-tested replacements: "기준환율" → "뉴스 값('기준환율')"
(lead with "the number on the news", keep the term in parentheses) · "은행 매도"
→ "은행 창구 값 — 내가 달러를 살 때 실제로 내는 값" (the bank-counter rate —
what I actually pay when buying dollars) · "달러로 받으면 유리하고" → "달러로
받는 **월급은** 늘고" (subject restored: the **salary** paid in dollars grows).
If a necessary term is unfamiliar to that audience, lead with the plain word and gloss the term in
parentheses on first appearance only.

### The result stays inside the video (title · description · IG caption)

The surfaces that send a viewer *to* the video — the YouTube title and
description, the IG caption — name the subject and the people and withhold the
outcome: the tally, the winner, the twist, the answer, the number that is the
payoff. A reader who already knows how it ends has no reason to press play, and
a description that walks the episode in order ("first we look at …, then …")
is a plot summary, not a hook. Two exceptions: the **Threads body** is read as
a post without the video (§3), so it tells the story and closes on a question;
a **fact or safety notice** can't be cut, so it shrinks to one line above the
sources. User directive 2026-08-19 (corrected twice on one episode — the title
carried the tally, then the description carried the turning points). The rule
lived only in session memory until 2026-09-03, and of the episodes published
since, the description gave the ending away in its own words on two of the
five read — so it now sits here, in `check-meta.js` (verbatim copies of
`COMPREHENSION.answer`), and in the content-reviewer's blind read (paraphrases).

## §3 Threads

- **Decide the intent before the draft: is this post going far, or opening a
  conversation?** Reach and replies come from different posts, and a post
  reaching for both usually misses both. Measured on 61 popular Korean posts
  (2026-09-19, [threads post styles study](https://github.com/ttalkkaklab/social-flow/tree/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-09-19-threads-post-styles)): the 19 posts
  carrying a question had a median 46 replies against 21 for the 42 without
  one, and their response rate ran the other way — 0.51% against 0.70%. A
  question buys conversation and sells likes. Pick which one you want.
- **Type, by what it buys** (same sample, medians):

  | Type | Views | Replies | Response rate |
  |---|---:|---:|---:|
  | Verdict request ("이거 어때?", "내가 잘못한 걸까?") | 32,000 | **59** | 0.48% |
  | Small talk / scene | 30,500 | 24 | 0.54% |
  | Personal story / confession | 27,000 | 19 | 0.41% |
  | Information / tip | 24,000 | **13** | 0.41% |
  | Fandom / match reaction | 21,000 | 23 | **1.33%** |

  The verdict request collects 4.5× the replies of an information post at
  comparable reach, and the shape behind it is one thing: **someone else holds
  the answer.** A question you already answered yourself collects nothing.
- **Information copy needs a stake or a memory hook.** Four of the five
  information posts in that sample were seen by 20,000–30,000 people and
  collected 7–16 replies — after reading one there is nothing to add. The
  exception was information the reader could answer with a memory of their own
  (a neighborhood restaurant reopening, 2.71% response). An episode summary or
  a news relay sits in the losing column by default: carry one judgment of our
  own, or a line that pulls the reader's own memory up, or don't post it.
- Body limit is 500 chars. **Length is not the rule — being read to the last
  line is.** Meta's ranking card predicts time on the post and time on the
  permalink page (the ten predictions are listed in the research doc and in
  grow-threads `references/growth-playbook.md` §Principles), and in the sample the
  four posts over 250 characters led every length band at 72,500 median views
  and 188 median replies — all four narratives carrying a time, a place and a
  person. Short stays the default because the timeline is scanned, not because
  long is penalized. Two lines that lose the reader are long.
- Structure: one line of observation/discovery → (optional) one line of
  elaboration → a closing question when the post is for conversation (the
  intent chosen in the first bullet decides; a post written to travel closes on
  a line that still leaves the reader something).
- **The biggest form is a hook plus a chain of your own replies.** One short
  hook post, then the substance in self-replies (`threads_publish`'s
  `replyToId`, one part per call). The reader clicks once and keeps clicking,
  which hits four of the ten ranking predictions at the same time — both
  post-then-another-post predictions and both dwell predictions. June's two
  most-viewed English posts (1.9M · 1.4M) were both this shape, and the "long
  chains get 8.5× the reach" figure is this, not one post filled to 500
  characters. Use it when the material is a list or a sequence of lines the
  reader can use as-is; a single observation stays a single post.
- **A video episode carries the video on the post itself** — pass the public URL
  of the clean cut (`video.mp4`) as `threads_publish`'s `videoUrl`
  (user directive 2026-08-19). Don't attach the video as a reply and don't settle
  for a bare link. One call completes it. The video plays inline in the timeline,
  so nothing links out and the link penalty below never applies.
- **No external link in the body.** The grounds are field data — the first 2
  link-in-body posts drew 9 and 21 views, 1/10th of the link-free posts from the
  same day, while the 2 reply-link posts drew 257 and 623 (2026-08-15). Even
  though Mosseri publicly walked back the link penalty (2024), our measured reach
  distribution says otherwise, so we follow the measurements. **Carrying the video
  on the post removes the problem outright** — which is why the reply link dropped
  to being the fallback for episodes that can't carry one.
- The body post stays in casual spoken register and is complete in itself — it
  has to stand as a post without the video. The body is the post; the video
  hangs off it.
- The fallback (no video file, or hosting is blocked) is a self-reply link — one
  line, "풀영상은 여기 →" / "full video here →", plus the IG reel permalink. The
  link defaults to the **IG reel, not YouTube** (same Meta ecosystem, so the exit
  penalty is smallest). Only with this fallback does publishing order matter:
  IG first → get the permalink → Threads. Putting an IG permalink in the `linkUrl`
  preview card returns 400, so it goes in the body text.
- Regular text posts in the growth loop follow the link policy in the channel's
  `growth-plan.md`.
- Hashtags ≤1 (ranking weight 0 — in practice we don't use them).

## §4 Instagram

- **Reels**: one public HTTPS videoUrl. Complete the hook in the caption's
  first 125 chars; a save/share prompt is optional. The profile grid crops to the
  centre 3:4 and the feed share to the centre square — titles and figures in the
  vertical center band (y≈420–1500) stay readable in both.
- **Carousel**: 1–10 images (API hard limit 10), all cards unified as JPEG
  (the IG API takes JPEG and force-crops to the first card's aspect ratio).
- Images and video can't be swapped after publishing (only the caption is
  editable) — the approval gate is the last chance.
- Hashtags: no fixed count — topic markers in the caption, not the first comment
  (grow-instagram `references/growth-playbook.md` §Captions; count optimization
  has no primary evidence).

## §5 Facebook

- Page posts. A 9:16 short of 3–90 seconds goes up as a Page Reel (`reel: true`);
  a longer video goes up as a regular Page video.
- Subheadings and bullet structure are allowed in the body — the highest
  information density of the four platforms.
- **Links are banned in the body → post them as the first comment via
  facebook_comment right after the post succeeds** (FB comment links are
  clickable and render a preview). Publishing isn't done until the first
  comment is up.
- Close with a case-collecting question — the FB algorithm weights comment
  dwell the highest.

## §6 YouTube Shorts

- Portrait 1080×1920 · 3 minutes or less = automatic Shorts classification (no
  separate flag). Local upload, so no public hosting needed. Upload quota is the
  videos.insert-only Video Uploads bucket — 1 unit per call, default 100/day,
  so there's no reason to ration episode publishing.
- **title required** — one sentence a person would say to a friend, ≤100 chars
  (the upload limit; angle brackets `<>` are rejected). It does two jobs at
  once: the stimulus and the topic noun. **The angle is §1 ②** — not the method
  or tool, the problem a stranger already feels. Example: not "스쿼트할 때
  무릎 안 아프게" ("keep your knees from hurting when you squat") but "무릎이
  아픈 이유" ("why your knees hurt"). Searchable proper nouns (program names ·
  regions) attach next to the problem: "베트남 임시거주 신고 안 하면 과태료 —
  2026년 7월부터" ("fines if you skip Vietnam temporary-residence registration
  — from July 2026"). The stimulus is the same strategy as the storyboard
  cover's `hookType` (the example above is fear) — if the title switches to a
  different stimulus, first-30-second retention (the Intro metric) drops.
  Continuity applies to the stimulus, not to the outcome — playbook §2 governs
  the title and description whatever the cover's hookType is. A short cover may
  open on the result (`hookType:"spoiler"`); the title it links from does not.
  **The topic noun sits in the first half** — the Shorts overlay and the feed
  tile cut the title off early (third-party tool pages put it at 40–50 Latin
  characters, so about half that in Korean; we haven't measured it ourselves,
  and `check-meta.js` warns past 30). What a title is not: a keyword stack, a
  news-desk headline (`軍, 발표 번복 논란`), the cover title copied over (the
  cover holds ≤16 characters; the title has room for the noun a search would
  type), or a suffix or closer that has already appeared on an earlier
  episode (`AI 5턴 토론`, `— …의 선택은?`) — the second time it's a template
  tell. Accurate: the title promises only what the video delivers. YouTube
  removes "egregious clickbait" — a title or thumbnail promise the video never
  addresses — without a strike, rolling out from India since 2024-12. Limit
  caps and emoji (YouTube Help). And the §2 test: if the result, the tally or
  the twist is in the title, it's a summary, not a title. The same contract
  holds on the 16:9 long-form lane; only the overlay cut-off is Shorts-specific.
- **thumbnailFilePath = the build's cover.jpg, required** — unset, a random
  frame becomes the thumbnail. Without phone verification (intermediate
  features) it's rejected and reported as thumbnailWarning (the publish still
  succeeds).
- **Always upload private first** (user directive 2026-08-19) — attach the
  thumbnail, subtitles, playlist and the portrait first frame, then flip to
  public. Publishing straight to public shows a mid-sentence frame while the
  cover is still being attached (publish rule 9).
- Custom thumbnails apply to **landscape surfaces only** — the portrait surfaces
  (Shorts feed · Shorts tab) take a separate frame, set in a browser at
  `studio.youtube.com/video/<id>/edit` → `⋮` over the portrait image →
  **"Select from video"** (measured 2026-08-19). Drive it with ego lite — the only
  browser lane (AGENTS.md §Tool lanes); where ego lite is missing, say so and stop
  rather than reach for another browser. The native app isn't needed, and `Change`
  in that menu is file upload, which only swaps the landscape surface. The emulator
  route in publish `references/shorts-surface-adb.md` covers the case where the
  picker is missing or the cover isn't among the candidates.
- **The verdict is not `oardefault.jpg`** — it stays 404 after the frame is set,
  and `oar2.jpg` answers 200 with a cached older frame. Read the tile's `img` src
  from the channel Shorts tab DOM (`youtube.com/@<handle>/shorts`) and confirm by
  eye. This only works once the video is public.
- **description** — the second hook, then the reason to watch, then the ask.
  Line 1 is the hook in different words from the title (`check-meta.js` fails a
  repeat), and it is what search results and the watch page show before
  "more". Every sentence names something concrete — a document, a date, a
  person, a place, a number that is *not* the payoff — and withholds what
  happened, why, or how much (§2). Concrete-and-withheld is what the data says
  works: across 8,977 headline A/B tests, headlines that were too vague gained
  clicks from more concreteness (+5.5%) and headlines that were too concrete
  lost them (−9.9%), and half of all headlines sat on the too-concrete side.
  The information gap is opened by a definite reference to a thing only the
  video shows (a "그 + noun" — the document, that evening) — not by abstract payload nouns (실체 ·
  정체 · 진실 · 비밀 · 의미 · 총정리), which promise a file with nothing in it,
  and not by a summary verb as the main clause (살펴봅니다 · 구분해 봤어요 ·
  확인해요 · 정리했습니다 · 풀었어요 · 담았습니다 — the narrator reporting what
  the video does; `check-meta.js` warns on it). 2–4 lines, then a closing
  question in a different shape each episode, then the one-line notice if the
  episode needs one, then the sources, then the hashtags. Long-form: the
  chapter list goes between the question and the sources, and chapter titles
  obey §2 like everything else.
- Hashtags 3–5 on the last line, `#Shorts` among them by preset (`formats.js`
  `hashtags.required`). That is a convention of ours, not a classification
  switch — YouTube Help classifies a Short by the file (vertical or square,
  ≤3 minutes) and lists the tag as optional; up to three hashtags show by the
  title, and past 60 every one is ignored.
- **Blind read before saving** — read the title and the description alone,
  with the video and scenes.js closed, and write one line: what do I now know
  about how it ends? If that line names the result, rewrite. The
  content-reviewer does the same read first, before it opens scenes.js, and a
  match with `COMPREHENSION.answer` — verbatim or in other words — is a P0.
- **`output/youtube/meta.md` layout** — this and nothing else. `check-meta.js`
  parses these headings, and the five files read on 2026-09-03 came in five
  different layouts:

  ```
  ## title
  <one line>

  ## description
  <line 1 — the second hook, different words from the title>
  <1–3 lines — concrete things, outcome withheld>

  <closing question — a new shape each episode>

  <one-line fact/safety notice — only when the episode needs one>
  출처
  · <source> — <where it was checked>

  #Shorts #<topic> #<topic>

  ## tags
  <comma-separated, 5–10>

  ## publish
  - playlist: …
  - containsSyntheticMedia: true|false
  - <anything the publisher has to know>
  ```

  `node check-meta.js output/youtube/meta.md` — exit 0 clean / 1 warnings /
  2 fix and rerun / 3 unreadable. It finds scenes.js from the episode layout
  by itself. exit 0 means "layout and verbatim leak clean", never "no spoiler".

- **Evidence, by grade.** Official: YouTube Help "Thumbnail & title tips"
  (accurate · succinct with the important words first · limit caps and emoji ·
  a searchable or an intriguing title depending on how viewers find the video
  · CTR on Home and Suggested in the first 24 h), YouTube Help on hashtags
  (three shown by the title, over 60 ignores all), Google India blog
  2024-12 on egregious clickbait. Peer-reviewed, English corpus: Aubin Le Quéré
  & Matias, *Scientific Reports* 2025 — 8,977 Upworthy headline tests, the
  concreteness curve above; Scott, *Journal of Pragmatics* 2021 — definite
  referring expressions and intensifiers are what open the information gap
  (Loewenstein 1994). Unmeasured by us: the 40–50-character overlay cut-off
  comes from tool pages, not a study. Korean corpus data on titles: none found.

## §7 Video specs (same as the produce contract)

- 1080×1920 / 30fps / H.264 High 4.1 / faststart. Main body 35–75s recommended,
  up to 120s when the story carries it, 180s hard cap (the Shorts limit). A
  channel narrows the band with `length_min_seconds` / `length_max_seconds` in
  its profile front matter, short form only — unset, the preset's 35–120s band
  stands, of which 35–75s is the recommendation, so a channel that says nothing
  behaves exactly as before. The 180s cap takes no profile key; it is the
  platform's.
- Safe zones: text zone x 176–904 · y 190–1350. Subtitle band y 1380–1560.
  - **The platforms' ad specs ask for more clearance than this** — Meta reels
    top 14% · bottom 35% · sides 6%, YouTube portrait ads left 48 · right 192 ·
    top 288 · bottom 672px. The intersection is **top 288 · below 1248 · left
    65 · beyond 888 right**, so our text zone falls short by 98px at the top,
    102px at the bottom, 16px on the right, and the subtitle band sits entirely
    outside it.
  - **We did not move the values anyway.** Both are **ad specs**, and no
    platform publishes organic numbers. They also govern text and logos, not
    subjects. The fact that subtitles on our published reels are visible and
    uncovered shows this ceiling overshoots.
  - To measure it, bring up actual reels/Shorts screens on the AVD in
    `skills/publish/references/shorts-surface-adb.md` and measure the pixels
    the UI covers directly. Until that measurement exists, the numbers above
    are a **reference ceiling** and `video-template.html`'s `--zone-*` is the
    source of truth.
  - Grounds: [camera technique research §06](https://github.com/ttalkkaklab/social-flow/blob/1eabc4fb598b99135fe39a1a2be1f7dbe07fd5a9/docs/research/2026-08-15-ai-video-camera-technique/index.html#vertical)
- Field-tested font minimums: cover title 108px · news title 74px · bullet
  title 44px · body 34px — smaller than this is
  unreadable on a phone.
- Cover (first screen) rules: hook title (≤16 chars + topic word) + hero
  figure; no subtitle line, no source. **The first frame of every surface must
  be the cover** — if an automatic frame (mid-speech, etc.) is still there,
  publishing isn't done.
- **The first second is measured when a subtitle sidecar was requested** — after
  the build, its first cue's start time is reported, with the t=0 frame captured
  beside it. Past 1.0s it warns; it never fails the build,
  because by then the episode is encoded and the fix belongs to the board (the
  hook sentence starts later than the cut does), not to the encoder.
- Never burn subtitles into a video. Optional SRT tracks may be uploaded separately to YouTube when requested.

## §8 Anti-pattern checklist (self-check before the approval gate)

- [ ] The same sentence appears verbatim on two platforms → copy-paste violation
- [ ] A link in the FB body → move to first comment
- [ ] A link in the Threads body → drop the link and carry the video on the post (§3).
      Only an episode with no video file falls back to a self-reply link
- [ ] **A Threads video episode with no video on the post** → `videoUrl` is missing.
      Attaching the video as a reply is the fallback, not the default
- [ ] A Threads post written for replies whose question **the writer already
      answered** inside the post → nobody else holds the answer, so nobody
      answers (§3 type table: verdict requests 59 median replies, information
      posts 13)
- [ ] A Threads post relaying information with **no judgment of ours and no
      memory the reader can answer with** → it gets shown and scrolled past (§3)
- [ ] The IG caption hook sits past the 125-char fold
- [ ] The YT title has no topic noun in its first half, contains <>, or a
      preset-required hashtag is missing (§6 · `check-meta.js`)
- [ ] The title/cover opens on a method or tool only — a first-time viewer can't read it as their own problem (§1 ②)
- [ ] The title/first line rides none of the four opening strategies (fear ·
      empathy · curiosity · showing the ending first), or opens on a different
      stimulus than the storyboard cover's `hookType` (§1 ②). Continuity
      applies to the stimulus, not to the outcome — playbook §2 governs the
      title and description whatever the cover's hookType is.
- [ ] The title, description or IG caption names the result — the tally, the
      winner, the twist, the answer, the payoff number (§2). `check-meta.js`
      catches a verbatim copy of `COMPREHENSION.answer`; the paraphrase is the
      blind read's
- [ ] The description walks the episode in order, or its main clauses are
      summary verbs (살펴봅니다 · 확인해요 · 정리했습니다 · 풀었어요) — report
      voice, not a hook (§6)
- [ ] A title suffix or closer that already appeared on an earlier episode (§6)
- [ ] `output/youtube/meta.md` is not in the §6 layout
- [ ] Unexplained jargon · over-compressed sentences (plain-language violation)
- [ ] **The reader has no stake** — if the post only works with our tool or
      pipeline name in it, change the material. Channel field data (Threads):
      with zero vocabulary tells and a clean style-check pass, our API-pitfall
      list still reached 1/7.6 of a same-age confession post that laid our own
      metrics bare. The axis that split them wasn't style — it was reader stake
- [ ] A numeric range got collapsed to its upper bound (fact distortion)
- [ ] AI-generated or character speech staged to look like a real person or
      news footage
- [ ] Hashtag limits exceeded (Threads >1; YT missing the preset's `#Shorts` or past
      60, where YouTube ignores every one)
- [ ] The brand logo shows in the cover's first 3 seconds (a skip signal)
- [ ] A requested subtitle sidecar's first cue starts later than 1.0s — the build
      measures it and warns, and a muted viewer spends that second with
      nothing to read (§7)
- [ ] The cut ends on an outro the channel doesn't publish, or drops the one it
      does — `shortform_outro` in the profile front matter (`on` when the key is
      absent) and `OUTRO` in `.work/format.env` have to agree
