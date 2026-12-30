# Publishing, Uploads & Character Live Directives

> Canonical domain directives extracted from [CLAUDE.md](../../CLAUDE.md). Precedence: later-dated directive wins.

## Contents

- [TikTok Shop affiliate videos (user directive, 2026-12-30)](#tiktok-shop-affiliate-videos-user-directive-2026-12-30)
- [Episode numbers on uploads (owner directive, 2026-11-29)](#episode-numbers-on-uploads-owner-directive-2026-11-29)
- [Character live start (owner directive, 2026-11-22)](#character-live-start-owner-directive-2026-11-22)
- [TikTok private upload and cover (user directive, 2026-11-18)](#tiktok-private-upload-and-cover-user-directive-2026-11-18)

## TikTok Shop affiliate videos (user directive, 2026-12-30)

For an approved affiliate placement, verify the exact creator offer during planning.
Check commercial music rights and eligibility for the intended linking method separately.
Use the [TikTok Shop workflow](../../skills/publish/references/tiktok-shop-affiliate.md)
for a new upload or a link on an existing post. Apply the rules of the account's
market and the channel's upload route. Preserve private staging, disclosures and
existing public posts. Paid promotion requires its own spending authority.

## Episode numbers on uploads (owner directive, 2026-11-29)

Every channel keeps its episode identifiers in internal storyboards, libraries
and production logs. On every platform, use the unnumbered headline in upload
fields. Omit episode identifiers in every language from titles, descriptions,
captions, hashtags, first or pinned comments, covers, video, audio and subtitles.
Check the actual media and platform copy before upload, including reused assets.

## Character live start (owner directive, 2026-11-22)

Before broadcasting, ask whether to start when the spoken opening, first topic segment, two spoken welcomes and ten moving standby clips are ready, show a local preview first,
or cancel. Honor the answer for that session. Use a calm fixed shot. Send the host portrait, selected voice sample and exact dialogue
to GenAI image-to-video with MSR conditioning. Play the generated voice and picture together at 720×1280. Do not offer an upscale, a dance
loop or a separate mouth composite. A user who asks for the watch link while generation is running
gets the reserved unlisted room and its actual status. Generate 3–5 second listening clips for the broadcast concept on the production GPU. Anchor both ends to the same shot. Shuffle the standby pool and avoid a repeat across shuffles. Interrupt standby on the first frame with ready speech. Play an on-air utterance through its last sample. Generate the next segment during playout from the current line, recent answers and real chat. Use the reserved topic in the opening and invite viewers to comment. While the room is live, rotate welcomes suitable for everyone and self-contained host lines while new videos render. Give ready viewer answers the next sentence boundary. Limit concurrent video requests with `maxConcurrentVideos` (default 3), prioritize viewer jobs and drop stale host results when the conversation changes. Replace held standby shots before ingest. See [Character LIVE](../../skills/live-character/SKILL.md).

## TikTok private upload and cover (user directive, 2026-11-18)

Every new TikTok publication starts private (Only you / SELF_ONLY). Follow an
explicit channel instruction for native app delivery and private drafts. Otherwise
use ego lite for the cover. Save the cover while private, reopen it to inspect the saved image and
profile crop, then switch that same post to Everyone and verify the public cover.
A successful upload is not public completion. If cover editing or verification is
blocked, keep the post private and report the blocker; never publish first, remove
truthful disclosures, or re-upload to work around it. Reuse the episode's existing
publishing authorization. Follow `skills/publish/references/tiktok-private-cover.md`.
This is the publishing workflow, not a new backend quality gate.
