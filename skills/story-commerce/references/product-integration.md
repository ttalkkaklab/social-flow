# Narrative Product Integration Playbook

Reference playbook for [story commerce](../SKILL.md). Synthesizes peer-reviewed product-placement psychology and cross-market vertical-drama/social-commerce patterns into reusable authoring guidance for narrative channels. Numerical conversion ranges and regional or legal notes below are **working hypotheses or examples** — always verify current platform terms, local advertising law and actual channel metrics before acting.

## Contents

- [Core Behavioral Principles](#core-behavioral-principles)
- [The Eight Integration Types](#the-eight-integration-types)
- [Beat Examples by Integration Type](#beat-examples-by-integration-type)
- [Off-Video Conversion Bridge](#off-video-conversion-bridge)
- [Stage-by-Stage Verification and Compliance Matrix](#stage-by-stage-verification-and-compliance-matrix)
- [Post-Publish Funnel Diagnostics](#post-publish-funnel-diagnostics)

## Core Behavioral Principles

1. **Memory vs. persuasion trade-off.** Blatant, plot-incongruent placements raise brand recall because they disrupt expectations, yet they activate the Persuasion Knowledge Model (Friestad & Wright, 1994) and hurt brand attitude (Russell, 2002). Viewers who strongly like a show penalize intrusive placements most severely (Cowley & Barron, 2008), and repeating prominent placements triggers attitude boomerang while subtle placements tolerate repetition (Homer, 2009).
2. **Cognitive and affective fit protect immersion.** Deep narrative transportation reduces counter-arguing and increases attitude alignment (Green & Brock, 2000; Van Laer et al., 2014). Placements work best when the item fits both story logic (*cognitive fit*) and scene emotion (*affective fit*; Gillespie, Muehling & Kareklas, 2018).
3. **Disclosures vs. parasocial buffers.** Mandatory ad and AI disclosures activate persuasion knowledge and can dampen immediate attitude when intrusive (Boerman, van Reijmersdal & Neijens, 2012), but high source credibility, natural integration and recurring character attachment moderate reactance (Boerman et al., 2017). Hiding required disclosures risks platform penalties and permanent trust loss; keep disclosures transparent and protect story craft.
4. **Role split for AI-rendered characters.** Virtual or AI presenters excel at visual consistency, mood and storytelling, but face a credibility gap when claiming lived tactile experience (skin texture, taste, multi-day wear). On AI-rendered channels, let the story establish desire and emotional context while the real marketplace listing (unfiltered photos, verified buyer reviews, ratings) supplies physical validation. Human-presented channels may include truthful firsthand trial evidence within local ad law.
5. **Working commerce hypothesis (entertainment-first funnels).** Across short-form shoppable ecosystems (Douyin branded micro-dramas, TikTok Shop, YouTube Shopping), aggressive hard-sell hooks often generate curiosity clicks paired with weak checkout completion and early swipe drop-offs, whereas story-led soft integration tends to sustain completion rate and build higher-intent clicks. Treat this as a hypothesis to validate against your own channel's cohort metrics rather than a guaranteed conversion lift.

## The Eight Integration Types

Scope: **narrative entertainment** (shorts or long-form). For factual reviews, tutorials or explainers, use the promise-and-proof evidence contract (`evidence_led`) instead of forcing a fictional plot.

| ID | Type | Narrative Role of Product | Expected Reactance | Best Categories & Fit |
| --- | --- | --- | --- | --- |
| **T1** | **Memory-Token & Secret-Sacrifice Gift** | Proves a character remembered an unspoken wish or paid a quiet cost | Very Low | Bags, jewelry, fragrance, gift sets; romance & family stories |
| **T2** | **Aspirational Wardrobe ("Get the Look")** | Zero spoken mentions; styling and atmosphere spark imitation desire | Lowest | Apparel, bags, shoes, accessories; recurring episodes |
| **T3** | **Everyday Micro-Crisis Prop Savior** | Resolves a realistic local snag through visible physical action | Low | Weather gear, bags, pouches, practical tools; slice-of-life & comedy |
| **T4** | **Serialized Chekhov's Gun** | Planted casually in an earlier episode, echoed, then paid off in a later climax | Very Low | Signature bags, watches, outfits, fragrance; multi-part series |
| **T5** | **Intimate Ritual & Sensory Mood** | Anchors preparation, packaging tactility or scent memory without efficacy claims | Low | Fragrance, cosmetics packaging/gifts; AI-safe beauty integration |
| **T6** | **Glow-Up / Counterattack** | Visual armor signaling agency or reversal after a setback | Moderate | Blazers, statement fashion, watches; revenge, workplace or transformation arcs |
| **T7** | **Playful Misunderstanding & Couple Twist** | Resolves an everyday misunderstanding as the affectionate or comic punchline | Low | Couple items, gifts, casual lifestyle goods; lighter episodes |
| **T8** | **Direct Pain-Solution / Hard-Sell Demo** | Opens with sales pitch, synthetic before/after or buy-now script | Very High | **Rejected** on narrative entertainment; causes swipe drop-off and compliance risk |

## Beat Examples by Integration Type

Illustrative pacing for a 60–90 s vertical short. On long-form episodes, adapt beat placement to scene structure — **never** scale close-up durations proportionally to total runtime.

### T1 — Memory-Token & Secret-Sacrifice Gift
1. **Opening (first beats):** Relational tension or disappointment (missed date, mysterious absence). Keep product off screen.
2. **Escalation:** Misunderstanding deepens beside a small visible clue of hidden effort (fatigue, receipt, extra shift).
3. **Discovery:** Recipient uncovers the real effort behind the partner's absence.
4. **Hero Payoff:** Gift emerges from packaging. Hold one clear, unobstructed view matching the real SKU verbatim (`moments[].requiresRead` + `readWindow` in untrimmed shot seconds). Dialogue centers on memory or earned cost, not spec lists.
5. **Close:** Warm acceptance beat; zero spoken buy-now CTA.

### T2 — Aspirational Wardrobe ("Get the Look")
1. **Opening:** Emotional or relational beat framing silhouette naturally within the location.
2. **Movement:** Walking, turning and gesture show drape and fit without mentioning clothes.
3. **Visual Anchor:** One organic detail moment (adjusting a sleeve, holding a strap, mirror glance) giving crisp SKU visibility.
4. **Close:** Character payoff; route curious viewers through authorized off-video copy.

### T3 — Everyday Micro-Crisis Prop Savior
1. **Opening:** Sudden local snag (tropical downpour, broken strap, spilled items).
2. **Stakes:** Risk to the outing, task or shared moment.
3. **Action Solution:** Character uses the item so real physical utility resolves the snag on camera with zero feature-reciting lines.
4. **Relational Payoff:** Resolving the snag shifts the relationship forward.

### T4 — Serialized Chekhov's Gun (Multi-Episode)
- **Plant (earlier episode, `serial.phase: "plant"`):** Casual 1–2 s background presence or passing glance; zero spoken mention; do not force a spotlight or mandatory commerce link (`linkThisEpisode: false` is valid).
- **Echo (middle episode, `serial.phase: "echo"`):** Item reappears tied to a character choice; keeps its stable `propId` and exact visual identity.
- **Payoff (climax episode, `serial.phase: "payoff"`):** Emotional meaning lands with a clear hero read; attach the primary commerce bridge here. Use `promises` `outgoing`/`incoming` arc links only when the object actually carries an open story question.

### T5 — Intimate Ritual & Sensory Mood (AI-Safe Cosmetics / Fragrance)
1. **Opening:** Pre-date anticipation, quiet morning light or hesitation.
2. **Ritual:** Tactile interaction with exact real packaging (lifting bottle/case, clicking cap, tucking into pouch) with crisp diegetic sound. On AI channels, show zero synthetic skin improvement or live swatch claims.
3. **Sensory Echo:** Ritual visibly shifts anticipation, recognition or intimacy between characters (not decorative filler).
4. **Close:** Lingering mood shot; statutory disclosures handled per local law and channel policy.

### T6 — Glow-Up / Counterattack
1. **Opening:** Public dismissal, underestimation or workplace/social setback.
2. **Preparation:** Quiet resolve; character chooses the styling or signature item that marks their shift in agency.
3. **Reversal:** Character re-enters on equal or stronger footing; styling functions as visual armor while action/dialogue delivers the earned counter-move.
4. **Failure case to avoid:** Dropping a revenge makeover into a gentle slice-of-life romance breaks affective fit and triggers comment backlash.

### T7 — Playful Misunderstanding & Couple Twist
1. **Opening:** One partner misreads a hidden clue (for example, assumes a secretly chosen gift or outfit is for someone else).
2. **Escalation:** Comic or affectionate friction builds as both sides talk past each other.
3. **Punchline Reveal:** The product resolves the misunderstanding in one beat (size, personalization or shared inside joke), flipping suspicion into warmth or laughter.
4. **Failure case to avoid:** Explaining why the gag works or appending a sales pitch after the punchline kills the laugh and activates persuasion knowledge.

## Off-Video Conversion Bridge

Delivered video stays subtitle-free and free of burned-in marks. Stage 3 records **advisory proposals** in `storyboard/commerce.json`; `generate-cover`, `produce` and `publish` execute only verified, authorized actions:

1. **In-video (pure content):** Keep opening beats on story tension; place a clean, unobstructed hero view where the story earns it; end cleanly without spoken `"click below"` pitches.
2. **Cover & title (`generate-cover`):** Check that the selected cover neither spoils a concealed T1/T4 reveal nor misrepresents the confirmed SKU variant. Keep `episode_packaging` payloads strictly within their existing schema.
3. **Platform copy & first comment (`produce`):** Draft platform captions aligned with listing keywords and incorporate any authorized product pointer into the single episode `output/<platform>/first-comment.md` (never create duplicate first comments or assume pinning is authorized).
4. **Platform delivery (`publish`):**
   - Check actual platform tool schemas and account entitlements before promising shopping tags. Neither `tiktok_publish` Direct Post nor `youtube_publish` exposes native shopping-basket or shopping-sticker fields; platform shopping attachments require supported account UI workflows and must be verified before reporting success.
   - Preserve private-first staging rules. If a required commercial disclosure (such as TikTok branded content) is incompatible with private staging (`SELF_ONLY`), hold the post unpublished and log the exact blocker in `output/publish-log.md`.
   - Pin a comment only on explicit user request and only on a verified public post.

## Stage-by-Stage Verification and Compliance Matrix

Assign every check to the stage that actually holds the evidence. Never mark unseen media or unchecked live listings as verified.

| Stage | Verification Responsibility |
| --- | --- |
| **Story (`story-commerce` Stages 1–2)** | Confirm product identity, variant details, commercial model, serial phase and truthful claim boundaries. |
| **Direction (`story-commerce` Stage 3)** | Bind stable prop/costume IDs (`visual.props`, `visual.worn`, `wearerId`) and intended `moments[].requiresRead` + `readWindow` (untrimmed shot seconds). |
| **Image production** | Compare generated wardrobe/prop/shot images side by side against permitted real product references. |
| **Video & assembly (`produce`)** | Inspect selected video takes and final retained frames for visual drift (hardware, fabric thickness, colors, packaging). If a take drifts from the live SKU, repair the asset or withhold the commerce link. |
| **Publishing (`publish`)** | Confirm `revisions.verifiedMasterSha256` matches the exact uploaded master (re-checking parity if rebuilt); recheck live listing URL and variant stock when `listingUrl` is set and `serial.linkThisEpisode !== false` (exempting unlinked T4 plant/echo episodes and listing-free brand placements from marketplace URL checks); verify platform eligibility, commercial + AI disclosures, commercial music rights and local statutory rules (for example, current Vietnam cosmetics advertising rules and creator sample-trial rules before publishing cosmetics affiliate posts in Vietnam). |

### AI vs. Human Presenter Guardrails

| Category | AI-Rendered / Virtual Presenter | Human Presenter |
| --- | --- | --- |
| **Apparel, Bags, Accessories** | Exact real SKU worn, carried or gifted; zero invented zippers, altered transparency or lookalike counterfeits | Same listing-parity rules plus truthful personal fit notes |
| **Cosmetics & Fragrance** | Exact packaging as prop, gift or ritual only; **no** synthetic before/after skin results, fake swatch payoff, first-person AI usage claims or AI experts | Firsthand trial notes allowed only when actually tested, unfiltered and compliant with local cosmetic ad law |
| **Disclosures & Music** | Commercial/affiliate + AI-generated toggles + verified commercial music rights | Commercial/affiliate toggle + verified commercial music rights |

## Post-Publish Funnel Diagnostics

Evaluate only after a consistent attribution window (typically 48–72 hours) and sufficient sample size (avoid pivoting a planned serial arc on tiny counts such as fewer than ~1,000 views or ~30 product clicks). When an account lacks native basket metrics, evaluate saves, product-inquiry comments and tracked clicks instead.

| Metric Pattern (Sufficient Sample, Comparable Cohort) | Likely Root Cause | Hypothesis-Driven Next Action |
| --- | --- | --- |
| Weak opening hold or early swipe drop vs. channel baseline | Commercial cue or exposition appeared too early | Strip product cues from the opening beat; start strictly on character friction |
| Strong completion vs. baseline, weak product-link CTR (clicks / views) | Item blended into background or lacked a clear visual anchor | Add one legible hero moment (`requiresRead` + `readWindow`) at the emotional turn and verify off-video pointer copy |
| Healthy link CTR, weak click-to-order rate (orders / clicks) | Listing friction (price, weak buyer reviews, shipping cost, variant mismatch) rather than story failure | Audit the live listing and test a better-reviewed or better-matched SKU before rewriting the story format |
| Viewer comments flag "forced ad" | Dialogue praised specs or placement broke cognitive/affective fit | Remove spoken product praise; favor T1 (gift causality) or T2 (zero-mention wardrobe) |
| Reach throttle or platform link warning | Visual drift against live SKU or disallowed claim/disclosure mismatch | Re-run final-frame vs. listing parity check and audit claims/disclosures before linking future episodes |
