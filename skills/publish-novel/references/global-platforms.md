# Global Serial Platforms Playbook

> **Freshness** — verified 2026-12-19 · recheck every 90 days · source: Royal Road Terms & Knowledgebase (`https://www.royalroad.com/tos`, `https://www.royalroad.com/support/knowledgebase/83`, `https://www.royalroad.com/support/knowledgebase/84`, `https://www.royalroad.com/support/knowledgebase/88`, `https://www.royalroad.com/support/knowledgebase/114`), Patreon Posting Guide (`https://support.patreon.com/hc/en-us/articles/115004048046-Posting-to-your-Patreon`), Substack Publishing Guide (`https://support.substack.com/hc/en-us/articles/360037831771-How-do-I-publish-a-new-post-on-Substack`).

## Contents

- [Royal Road](#royal-road)
- [Patreon](#patreon)
- [Substack](#substack)

## Royal Road

- **Release mode:** `manual_only` (ToS §6 explicitly prohibits bots and automated access).
- **Moderation gate:** New fictions must be submitted together with Chapter 1 for staff moderation; chapter scheduling is unavailable until the fiction is approved.
- **AI & cross-posting rules:** Apply accurate AI-Assisted or AI-Generated classification tags when applicable. Cross-posted fictions may require ownership verification.
- **Cover:** Verify crop and readability at **400×600** (2:3).
- **Exclusivity / Stubbing:** Never assume leaving 1–3 chapters on Royal Road automatically complies with Amazon KDP Select. Track both `agreements[]` and `distributionInventory[]` in `book.json` and confirm contractual compliance before stubbing or enrolling in KU.

## Patreon

- **Release mode:** `manual_only`.
- **Early-access workflow:** Bind exact membership tier IDs, free preview boundaries, email/push notification preferences, and early-access public-unlock dates at post creation time.
- **Rights check:** Paid or early-access Patreon chapters count as active digital distribution; verify against any exclusive ebook contract (such as KDP Select) before publishing.

## Substack

- **Release mode:** `manual_only`.
- **Irreversible email hazard:** Publishing a Substack post sends emails and app notifications by default; editing or deleting the web post later cannot unsend delivered emails. Always verify `notifications.email` and audience (`free` vs `paid` + paywall divider) before confirming release.
- **Archive & exclusivity:** Email archives count as external digital distribution when evaluating KDP Select or exclusive digital agreements.
