# Reasons to return

Use story_return_review with action catalog. Choose the question a viewer might ask tomorrow. For example, let a recurring character make a costly choice. Let an experiment face a harder condition. Give newcomers today's answer. Show one familiar action and one meaningful variation. Omit returnPlan for a one-off. Never create an unpaid serial obligation just to encourage another visit.

In scenario_check.synopses[] put returnPlan next to promises. Use the same visible beat quotations. A minimal plan for an episode that asks who gets the last seat follows.

```json
{
  "version":1, "primary":"character",
  "repeat":"The courier helps strangers even on a bad day.",
  "variation":"Giving up her seat means walking home in heavy rain.",
  "recognition":{"beat":1,"quote":"She holds the bus door for a stranger."},
  "change":{"beat":2,"quote":"She gives him her seat and walks home."},
  "reason":"What would she give up next time?"
}
```

Add one distinct secondary only for a different test. For a prior gesture, use callback {episode,anchor:{beat,quote}}. Use evidenceScope keyed by motive to mark a callback comparison. A serial cliffhanger requires outgoingByMotive.cliffhanger pointing to a real promises.outgoing ID. Keep its first-beat answer in the next episode. For participation choose input.mode fictional with suggestion, proposed with suggestion and alternatives, or observed with suggestion, claim, platform, opaque evidenceId, observedAt and action citation. A poll also needs vote {options,counts,closedAt,rule:"unique_plurality",selected} using a zero-based winner. Omit names and links. Check the real source before claiming a vote. A matching count cannot establish provenance.

Give a fresh reader only the ordinary blind audience text. Ask what happened, what required earlier knowledge and what they would return for, accepting no reason. Reveal the plan afterwards. Compare returnCoverage by direction. Save the selected handoff with story_write. Upgraded clients include the plan in the synopsis revision. Older plugins can report stale readings, so use a matching plugin version before editing. Inspect story_read and storyboard_read for unmapped actions. Never put review text in dialogue or prompts.

For saved episodes call story_return_review with episode and action status. Supply action-specific fields under data. Use the current head as expectedHead (null initially). Record informalNote with stage, revision and note {readerLabel,outcome,missingContext,reasonOrNull,observations:[{quote,text}]}. Informal notes are editorial, never independent certification. To retract a source use withdrawInput with evidenceId and expectedHead even before any comparison. Remove any unsupported attribution from the next draft.

Use selectCut with platform, episode-relative video file and expectedHead for each release. Re-read status. Record recordCutCheck with platform, selectionDigest, boardRevision, editorId, durationMs, openingMs, payoffMs, expectedHead and roles for recognition and change. Each role has status present with startMs and endMs, or removed with null times. Inspect the actual cut before recording. This does not publish anything.

Use compareRetention with data.left and data.right from the same mature report window and edition. Keep native point or bucket boundaries. For cohortRate supply data.cohort with certified matched numerator and denominator. new_viewer_return uses first-time viewers who returned to another video on local days 1–7. strand_continuation uses source viewers who watched the assigned follow-up on a later date within its first 168 hours. Use an actual matched aggregate, never a ratio of two view totals. Skip unavailable metrics. Report the sample and uncertainty. Do not change defaults or infer causation.

If review provenance is uncertain, setReviewState with state suspended, expectedHead and reason. This affects the channel. Status and saved review panels then report pending. After reconciling the issue, transition to recovering, then informal. These transitions never grant independent verification. A damaged journal is read-only until restored from a known good copy. A matching prior quote alone never counts as reader agreement.
