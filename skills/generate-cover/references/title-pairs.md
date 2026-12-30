# Titles and thumbnails that compete for a click

Use this workflow for new episodes and requested improvements. Keep an explicitly approved title fixed. A standalone cover request ends with local artifacts. Do not start a public experiment, spend, or edit live metadata.

## Start with the viewer

Read the channel and episode. Preserve explicit locks or restricted phrases in storyboard/packaging-policy.json or channel assets/branding/packaging-policy.json, for example `{"lockedTitle":"The Last Crossing","avoid":["survivor"]}`. If `storyboard/commerce.json` exists with `status: "confirmed"`, check that the chosen title and thumbnail neither spoil a concealed product reveal (such as a T1 gift or T4 plant) nor misrepresent the confirmed SKU variant; keep `episode_packaging` inputs strictly within their documented schema with no extra commerce fields. Read episode_packaging with action brief and path. For evidence, use the audience's own queries and related viewing when available. Inspect youtube_topic_scout examples, including a typical counterexample. Treat public views as clues. If unavailable, label the idea as a hypothesis.

Before summarizing anything, name a feeling so strong it could interrupt scrolling. What unusually desirable position, risk or access does the viewer get to experience? For entertainment, remove the plot recap and ask if the premise still has force. Put two incompatible roles together, give an ordinary person a rule everyone else would envy, or put a relationship at stake. Check who actually recognizes, desires, needs or fears whom. A romantic promise needs evidence of romance. A single gag rarely sustains a whole video. Never invent humiliation, powers, intimacy, numbers or outcomes.

Draft two titles per distinct motive. Try exclusive advantage, status or relationship reversal, and a costly fantasy. For practical content, test coveted results, an unexpected constraint and avoiding an expensive mistake. Keep one search version when query intent matters. Lead with the trigger in natural audience language. Discard bland summaries, unsupported superlatives, foregone conclusions and versions differing only in adjectives. Record why someone unfamiliar with the series would skip each one.

Choose up to three. Use one visual contradiction, telling expression or recognizable proof. Give the hook room to breathe. The thumbnail adds the tension missing from the words. Verify the actual opening and the later scene that pays for the click. Inspect full and phone previews. Keep all graphics off moving footage. If the user explicitly requested a host-generated still, retain references and prompt, place its unchanged PNG or JPEG under storyboard/cover-art and use episode_cover source `{"kind":"art","file":"choice.png","sha256":"<actual lowercase digest>"}`. This is cover art only. Use the authorized route for any new image.

## Make the trigger visible

Keep one proof of the premise visible at 160×90. A glance, hand, object or visible rule must agree with the headline. Read dialogue before drafting the hook. Try the character's most revealing contradiction against the image, or let the losing side voice the cost of the viewer's advantage. If the same pose could sell the next episode, change the action or relationship in the art. If the words name a skill and the picture shows a different skill, change one. A short headline still fails if the viewer cannot tell why they should care.

On a free landscape layout try one line under faces before splitting at a natural phrase break with `\n`. Set copy.placement to left, right, lower-left, bottom-band or foot-left. The last starts at 3.5% across and 67% down and ends before the duration badge. If the foot-left line falls on a bright region, compare copy.shade true to add a dark gradient behind it. Preserve the key gesture. Keep the default for channel templates. For Korean compare blackhansans for short emphatic type, pretendard for tight counters and paperlogy as a baseline. Set copy.font explicitly to reproduce the chosen look. Try copy.tileMaxPx of 14–20 within 10–22. This caps the em at tile scale. Inspect actual ink, line breaks, contrast and focus warnings after fitting. Use copy.emphasis on one fragment with copy.accent gold, ice or lime against a contrasting background. Keep the channel accent on stacked headlines. Check a textless option when the image is self-explanatory.

## Compare and choose

Use episode_cover set and render first. In episode_packaging compare, pass path and a plan. Here is one single-arm example. Use real shot IDs.

```json
{
  "viewer":"First-time fantasy viewer",
  "surface":"home",
  "mode":"single",
  "candidates":[{
    "id":"outsider","slot":"a","title":"The only mortal at a table of gods",
    "angle":"forbidden access","stimulus":"A powerless outsider holds the deciding vote",
    "viewerReward":"Command people who could destroy me",
    "skipRisk":"A generic throne room hides the imbalance",
    "hypothesis":"A tiny hand poised over the last ballot makes the power shift visible",
    "openingShot":"s0001","payoffShot":"s0014","proof":"The council waits for her vote"
  }]
}
```

Title mode reuses slot a and varies titles. Thumbnail mode fixes the wording across distinct files. Pair mode varies both. Use 2–3 candidates in these modes. Slots a, b and c are main, variant b and variant c. Vertical uses a only, single or local title comparisons. Keep feed swipes separate.

Show only blindPath to a fresh viewer. For a reviewer who can read only images, provide tileStripPath with blindTitles in order. Keep blindOrder and all notes hidden. Can the stimulus stop a scrolling viewer strongly enough to click? Allow skipping all. Ask what exactly triggered the impulse and what almost lost it. Then reveal previewPath, check the candidate against the story, identity and source files. An accurate description earns no stimulus points by itself. If nobody would click, change the premise or the picture. Require a concrete reason to skip and a concrete revision. For a series keep an explicit list of storyboard paths across rounds so that a new sibling or alternate cut cannot displace an episode. A simulated viewer cannot measure CTR.

Select with path, revision, candidateId and reason. For a storyboard stop at draft. After verifying the final cut repeat select with finalCutReviewed true. Write the draft title in the usual metadata section. Read again before delivery. Recompare on stale inputs. A matched title and reviewed master return handoff. Send the returned title, thumbnailFilePath and thumbnailSha256 together. Never silently fall back to main on missing, incomplete, stale or mismatched records. Legacy episodes without records retain the ordinary workflow. Verify the intended pair before every upload.

## Learn

Only on explicit authorization, consider the returned studioPlan in eligible desktop Studio after public release. Verify the actual UI and restrictions. Log revision, arm order, dates, native watch-time-share outcome and exposure in the publish log. Leave running tests untouched. A draw or inconclusive outcome supplies no winner. Avoid attributing a pair win to one variable.

For diagnose pass current and an array of history rows, each from verified Studio data. Example of a single row:

```json
{"videoId":"sample","channel":"demo","format":"long","surface":"suggested","window":"24h","cohort":{"language":"ko","audience":"new","genre":"fantasy","durationBucket":"5to15"},"complete":true,"paid":false,"edited":false,"activeTest":false,"unit":"percent","impressions":5400,"ctrPct":3.4,"introPct":65}
```

Use the same window since release and separate Home, Browse features, Search, subscriptions and Suggested. Pass nativeWinner on current only for a verified Studio win. Skip missing data. The comparison is observational and video-wide intro cannot explain a single arm. No aggregate view-count proxy. Record one change to try on the next comparable episode.
