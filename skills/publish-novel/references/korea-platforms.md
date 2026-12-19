# Korean Novel Platforms Playbook

> **Freshness** — verified 2026-12-19 · recheck every 90 days · source: Munpia FAQ (`https://nhelp.munpia.com/faq?page=14`), Novelpia Terms & FAQs (`https://novelpia.com/page/terms_of_use`, `https://novelpia.com/faq/all/view_4192599/`, `https://novelpia.com/faq/197/view_6023277/`), Naver Terms & Challenge League Help (`https://policy.naver.com/policy/service.html`, `https://help.naver.com/service/5634/contents/17126?lang=ko&osType=COMMONOS`, `https://help.naver.com/service/5634/contents/21245?lang=ko&osType=COMMONOS`), Postype Help (`https://help.postype.com/hc/ko/articles/360000145354`).

## Contents

- [Automation Policy](#automation-policy)
- [Munpia](#munpia)
- [Novelpia](#novelpia)
- [Naver Challenge League](#naver-challenge-league)
- [Postype](#postype)

## Automation Policy

Munpia, Novelpia, and Naver Challenge League restrict automated bots/scripts and require verified personal account operation. Export formatted payloads under `dist/[release-id]/serial/[platform]/` and perform registration, chapter submission, and visibility changes manually in the user's signed-in browser. Record outcomes with `novel_release`.

## Munpia

- **Release mode:** `manual_only` (personal verified account required).
- **AI provenance hazard:** Munpia casting guidance explicitly rejects directly AI-generated manuscripts and covers. Check `book.json` provenance before applying to casting or paid promotion programs.
- **Formatting:** Plain text chapters (`serial/munpia/ch-NNN.txt`) + separated author notes (`ch-NNN.author-note.txt`); target 3,000–5,500 characters per episode.
- **Workflow:** Register work metadata → paste chapters manually → distinguish secret/draft vs scheduled vs public release.

## Novelpia

- **Release mode:** `manual_only` (automated posting restricted under Terms of Use).
- **PLUS monetization thresholds:** Requires at least **15 serialized episodes excluding prologue**, at least **3,000 non-space characters** per episode, and completed settlement registration. Local files alone do not establish PLUS eligibility.
- **AI provenance hazard:** Major Novelpia contests (e.g., 2026 contest FAQ) prohibit generative AI in prose and illustrations. Verify program-specific rules before entering contests or applying for PLUS.
- **Exclusivity:** Track `novelpia_exclusive` vs `non_exclusive` explicitly in `book.json` `agreements[]`; switching a setting locally never terminates an active platform agreement.

## Naver Challenge League

- **Release mode:** `manual_only` (Naver Terms prohibit unauthorized automated login and posting).
- **Covers:** Custom covers are **unavailable** in Challenge League; pick a genre-specific default cover on the platform.
- **Scheduling hazard:** Removing a schedule while editing and saving an episode can publish it immediately, and notice conversions can expose previously private content. Verify visibility carefully before saving.

## Postype

- **Release mode:** `manual_only` (verify account and monetization settings directly).
- **Paywall boundary:** Postype's native paid-content divider, point price, teaser preview, buyer access, and membership tiers must be configured in Postype's editor; a Markdown divider in `serial/postype/ch-NNN.md` does not enforce a paywall.
- **External traffic tip:** Sharing direct external links (SNS/blog) avoids internal discovery-fee surcharges on purchases.
