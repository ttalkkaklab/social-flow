---
name: review-recent
description: >
  Reports how the last few published videos did on YouTube and Instagram. Use when the
  user asks to "최근 영상 피드백", "유튜브 인스타 평가", "게시분 보고서", "지표 보고서 만들어", "review recent posts",
  "feedback on the last videos". Calls content_feedback for the last 5 posts per platform,
  writes a chart-first HTML report under data/[channel]/growth/review-recent.html, and
  opens it.
argument-hint: "<channel> [limit]"
allowed-tools: ["mcp__social-flow__story_return_review", "mcp__plugin_social-flow_social-flow__story_return_review", "mcp__social-flow__episode_packaging", "mcp__plugin_social-flow_social-flow__episode_packaging", "Read", "Write", "Glob", "Bash", "AskUserQuestion", "mcp__social-flow__content_feedback", "mcp__plugin_social-flow_social-flow__content_feedback"]
---

For CTR questions use episode_packaging diagnose with [verified Studio rows](../generate-cover/references/title-pairs.md). Keep missing data unknown. Separate Shorts feed behavior from thumbnail CTR.

**Automatic execution policy:** Read [automation guidance](../_shared/automation-guidance.md) first. Creative rules and review findings guide improvements; scores, review/hash/freeze records, CTA choices and intermediate approval steps do not block authorized work. Preserve actual external-action authorization and stop at the artifact the user requested. This policy supersedes older quality-gate wording below.


# Feedback on recent posts — HTML report

For a return-viewing request, use the [return viewing guide](../story/return-viewing.md). Compare only matching reported segments. Mark unavailable cohorts explicitly.

Scores the latest YouTube and Instagram posts **in separate platform sections**. Don't
spell the scores out in chat. Write an HTML built around tables, funnels and bar
charts, then open that file.

```
/social-flow:review-recent my-channel
/social-flow:review-recent my-channel 5
```

## Procedure

1. **Confirm the channel** — with no argument, look through `data/*/profile.md` and
   pick the channel. If there's no `data/<slug>/profile.md`, point at
   `/social-flow:channel add` and stop.
2. **Call the tool** — `mcp__social-flow__content_feedback`
   - `channel`: slug
   - `limit`: the argument, or 5 (max 10)
   - `days`: 28
   - `outputPath`: `data/<slug>/growth/review-recent.html` (relative to cwd)
3. **Archive copy** — copy it once more into the same folder as
   `review-recent-YYYYMMDD-HHMM.html` (overwrite history).
4. **Open it** — if ego lite is around, open the report over `file://`. Otherwise just
   report the path.
5. **Report in chat** — one line with the path + per platform "fix N · watch N ·
   pending N". The per-episode numbers belong to the HTML. Don't redraw the table in
   chat.

## Metrics (the tool is the source of truth)

The comparison baseline is the **median across these N episodes**. No absolute lines
like YouTube's 70% at 30 seconds.

| Platform | What to look at | Lever to pull when it drops |
| --- | --- | --- |
| YouTube | early pass-through `engagedViews/views` · average view % · views · shares against engaged views | hook · retention · angle (if views alone are low while hook and retention hold, treat the title as the problem) · shares |
| Instagram reels | 3-second drop-off · average watch seconds · shares against reach | hook · retention · shares |

Shares read against `engagedViews` on YouTube — the views that got past the
opening — because that platform gives no reach number, and dividing by raw views
would fold a weak opening into the share rate and bill one problem twice.
Instagram reads them against reach. Same lever either way: a forward puts the
video in front of someone the recommendation never chose.

YouTube click-through rate, subscribers per episode, and per-reel follows on Instagram
are either not given by the platform or unstable. Leave those cells empty in the
report rather than pretending they don't exist.

A platform without a token gets "none" in that section only; write the rest.
If both fail, stop and point at setup-youtube / setup-instagram.

## Rules

- Don't have a human re-polish the report. The HTML the tool wrote is the artifact.
- Don't change growth loop state (`growth-plan.md`). Observe only.
- Don't call publish tools.
