---
name: publish-novel
description: >
  Prepares approved novel releases. Stops at required human actions. Use when the user
  asks to "소설 출시해", "문피아/노벨피아/네이버/포스타입 올려", "로열로드/패트리온/서브스택/KDP 게시",
  "publish novel", or record release outcomes for a packaged book under
  data/[channel]/novels/[book]/. Verifies immutable release manifests, platform ToS, AI
  provenance, rights conflicts, and crash-safe release receipts, handing browser login,
  disclosures, and irreversible publishing actions to the user in ego lite or their browser.
argument-hint: "[channel] [book-slug] [platform]"
# novel_release is left un-pre-approved so every release ledger mutation requires explicit confirmation.
allowed-tools: ["Read", "Glob", "Bash", "AskUserQuestion", "mcp__social-flow__project_manage", "mcp__plugin_social-flow_social-flow__project_manage", "mcp__social-flow__novel_manage", "mcp__plugin_social-flow_social-flow__novel_manage", "mcp__social-flow__novel_check", "mcp__plugin_social-flow_social-flow__novel_check"]
---

# Novel release preparation and handoff

This skill prepares an already-packaged novel release under
`data/[channel]/novels/[book]/dist/[release-id]/` for publication on Korean and global
platforms, enforces platform policy and rights boundaries, and records crash-safe release
receipts via `novel_release`.

Read the relevant platform playbook before any release step:
- [Korean platforms](references/korea-platforms.md) (Munpia, Novelpia, Naver Challenge League, Postype)
- [Global serial platforms](references/global-platforms.md) (Royal Road, Patreon, Substack)
- [Amazon KDP](references/amazon-kdp.md) (Kindle eBook & KDP Select)

## Absolute safety rules

1. **Respect platform automation bans (ToS first).** Naver Challenge League, Royal Road, Novelpia, and Munpia restrict automated bot posting without prior platform permission. User approval never overrides a platform's Terms of Service. On `manual_only` or `prohibited_bots` platforms, prepare verified local payloads and hand off the upload to the user rather than automating submission clicks.
2. **Bind every release to an immutable package.** Read `dist/[release-id]/manifest.json` before preparing an operation. If the manuscript, cover, or metadata changes, rebuild a fresh release with `novel_package` first.
3. **Never self-certify HITL approval.** Present the exact target platform, account identity, release digest, chapter set, cover, pricing/audience, email/push settings, AI provenance declaration, and active rights agreements to the user via `AskUserQuestion` before preparing or reserving any external action.
4. **Separate drafts from releases.** Scheduled posts, moderation submissions that auto-publish, paid posts, newsletters that send email, and KDP submissions are **release actions**, never passive drafts.
5. **No automatic retry after `unknown`.** If a browser session crashes or an upload outcome is ambiguous, record `status: "unknown"` in `novel_release` and reconcile the actual remote account/work state before retrying.
6. **Browser lane only (`ego lite`).** When opening a signed-in dashboard for user-assisted handoff, use `ego lite` (`ego-browser` skill) on macOS in the user's requested profile and one task space. Always hand login, 2FA, CAPTCHA, identity verification, tax/payout setup, AI declarations, and final publish clicks to the user. Never ask for passwords in chat.

## Procedure

1. **Pre-flight check.**
   - Call `project_manage` (`action: "status"`), `novel_manage` (`action: "status"`), and `novel_check` for the target platform(s).
   - Call `novel_release` (`action: "read"`) to check existing remote works and any unresolved `unknown` operations.
   - If the target platform is `blocked` (e.g., Korean language on KDP, unverified AI provenance, or an active exclusivity conflict), stop for that platform and report the exact findings and remediation.

2. **Present release packet for user authorization.**
   - Show the user:
     - Immutable `releaseId` and `releaseDigest`
     - Target platform capability (`manual_only` vs verified draft workflow)
     - Exact title, blurb, genre/tags, cover path, chapter list, and AI disclosure fields
     - Active agreements and external distribution inventory affecting this platform
   - Obtain explicit user confirmation before proceeding.

3. **Prepare release intent.**
   - Call `novel_release` (`action: "prepare"`) with `releaseId`, `platform`, `chapterId` (or `null` for book-level actions), `visibility`, `notifications`, and `scheduledAt`.
   - For `manual_only` platforms (default across all current platforms), guide the user step by step with the exact files in `dist/[release-id]/serial/[platform]/` or `dist/[release-id]/kdp/` and the platform playbook checklist.

4. **Verify and record observed outcome.**
   - After the user completes the upload/publish step in their browser (or after reconciling an interrupted run), record the observed state (`draft_verified`, `review_pending`, `scheduled`, `live_verified`, `unknown`, or `failed`), remote work/chapter URLs, and account ID via `novel_release` (`action: "record_manual_outcome"` or `"reconcile"`).
   - Never treat an editor click as proof of publication; verify the actual saved title, body, audience/paywall boundary, cover, and schedule in the platform dashboard.
   - Refresh the offline review library (`node skills/channel/references/review-library.js data/[channel]`) so the **Storyboards -> Novels** view stays current.
