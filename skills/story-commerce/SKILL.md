---
name: story-commerce
description: >
  Integrates affiliate or PPL products into stories; stops at board handoff.
  Use when an episode includes a product for affiliate commission, TikTok Shop,
  YouTube Shopping, Shopee, or branded PPL — including "상품 넣어서 스토리",
  "제휴 상품 스토리보드", "PPL 자연스럽게 넣어줘", "수수료 수익 스토리", or
  "embed a product in this episode". Story writes general prose; storyboard
  directs shots; produce builds media; publish uploads and links posts.
argument-hint: "[product or brief] [integration type T1-T7 or episode]"
allowed-tools: ["Read", "Agent", "AskUserQuestion"]
---

# Story Commerce

Integrates an affiliate, sponsored or brand-owned product into an episode's synopsis, detailed story and storyboard without breaking immersion or platform rules. Stops at the directed board handoff — never generates media, alters budgets/approvals or executes publishing actions. The taxonomy, beat examples, compliance checklist and post-publish diagnostic guidance live in [product integration](references/product-integration.md).

For standalone authoring requests, the coordinator owns Stage 0 and delegates prose or direction to [episode writer](../../agents/episode-writer.md) and [episode director](../../agents/episode-director.md) through [episode authoring handoffs](../_shared/production-workflow.md#episode-authoring-handoffs). Audit-only requests remain read-only.

## Durable commerce record (`storyboard/commerce.json`)

Keep commerce decisions outside `storyStages` and `episode_packaging` (neither schema accepts extra keys). For saved episodes, the coordinator owns one episode-local file `storyboard/commerce.json` and reloads it at every handoff (writer, director, reviewer §2, cover, produce, autoproduce, publish):

```json
{
  "version": 1,
  "status": "confirmed",
  "scope": "episode",
  "provenance": "hitl",
  "integrationType": "T1",
  "products": [
    {
      "productName": "Example black mini handbag",
      "commercialModel": "affiliate",
      "listingUrl": "https://shop.tiktok.com/vn/pdp/...",
      "category": "bag",
      "variantDetails": "black pebble leatherette, gold turn-lock clasp",
      "propId": null,
      "reads": [],
      "disclosuresRequired": ["affiliate", "ai_generated"],
      "sampleVerified": "not_required"
    }
  ],
  "serial": null,
  "revisions": { "synopsisRevision": null, "storyRevision": null, "boardRevision": null, "verifiedMasterSha256": null },
  "holds": [],
  "pendingChecks": ["prop_registered", "image_parity", "video_take_parity", "live_listing_recheck", "platform_disclosure_compat"]
}
```

- Valid `status` values: `"declined"` (explicit opt-out — prevents re-asking on resume), `"pending_selection"` (user asked for recommendations), `"pending_evidence"` (product commissioned but SKU/claims still missing — never fabricate), `"confirmed"`.
- For T4 serialized arcs, set `serial: { "phase": "plant"|"echo"|"payoff", "originEpisode": "<slug>", "originRevision": "<rev>", "linkThisEpisode": false|true }`.
- Keep any active parity, evidence or disclosure blocker in `holds` (for example `"missing_product_evidence"`, `"visual_parity_mismatch"`, `"disclosure_incompatible_with_private"`) so unattended queues and `publish` never flip or attach links past an open blocker.
- For chat-only inline requests (including multi-candidate pitches), keep one shared decision in conversation context without creating episode files.

## Stage 0 — Coordinator HITL check (exclusive owner: coordinator)

Run Stage 0 **once** in the coordinator before filling `storyStages` or drafting a new synopsis — never inside subagents, and never twice when `/storyboard` delegates to `story`:

1. **Check existing state first:**
   - If `storyboard/commerce.json` already exists, reload its `status` without repeating the initial opt-in question unless the user explicitly asks to add, change or remove product integration:
     - `"declined"` → skip `story-commerce`.
     - `"confirmed"` → reuse the saved decision and product constraints.
     - `"pending_selection"` → resume directly at confirming one of the proposed `T1`–`T7` angles (do not re-ask yes/no).
     - `"pending_evidence"` → ask only for the missing product/SKU/claim evidence (do not re-ask yes/no).
   - Treat incidental story brand mentions (*"his father's old Casio"*) as story context, not commercial intent.
2. **Branch on execution mode:**
   - **Unattended runs** (`autoproduce` growth loops or scheduled refills): never pause for HITL and never invent a product. Reuse an explicit episode or standing growth-plan commerce brief when present; continue ordinary non-commerce storytelling when absent; if a commissioned placement lacks required product evidence, record `status: "pending_evidence"` and report it unresolved.
   - **Interactive runs** (new synopsis via `story`, `/storyboard` or human-invoked `autoproduce`, including multi-candidate sets): if the user has not already declined or confirmed product details in this request, ask with `AskUserQuestion` (or a direct conversation question where `AskUserQuestion` is unavailable) before drafting:
     - `No — pure story only` → record `status: "declined"` and skip `story-commerce`.
     - `Yes — embed a specific product` → collect the product, listing/brand details (if any) and commercial model before Stage 1.
     - `Yes — recommend product & integration angle` → set `status: "pending_selection"`, propose 2–3 channel-fitting `T1`–`T7` angles (respecting channel profile and format), and wait for the user's pick before Stage 1.
   - If the user already opted in AND asked for recommendations in the same message, go straight to proposing 2–3 angles without repeating the yes/no question.
   - Skip Stage 0 on scoped edits to an existing synopsis unless the edit adds, replaces or removes a product.
3. **Canonical sequence:**
   `Coordinator Stage 0 decision (reload/HITL → storyboard/commerce.json) → Confirmed product constraints → Writer Stage 1 integration choice → storyStages → Synopsis → Detailed story → Writer Stage 2 audit → Blind read (isolated) → Reviewer §2 post-blind commerce comparison`.

## Stage 1 — Pre-synopsis integration brief (after opt-in, before `storyStages`)

1. **Confirm product scope.** Default to one hero item per episode so attention stays focused; allow coordinated multi-item sets (such as a full outfit) or non-affiliate brand PPLs without marketplace URLs when the brief calls for them. Keep unverified listing attributes explicitly marked `unverified`.
   For TikTok Shop affiliate links, follow [offer and soundtrack planning](../publish/references/tiktok-shop-affiliate.md#before-production) before fixing the wardrobe or props. Record the target market, offer and intended linking step in the existing commerce record. Skip listing checks for unlinked serial appearances.
2. **Choose the narrative mode:**
   - For **narrative entertainment**, select one primary type from `T1`–`T7` in [product integration](references/product-integration.md#the-eight-integration-types):
     - **T1 Memory-Token & Secret-Sacrifice Gift** — item proves unspoken care or memory at the emotional turn.
     - **T2 Aspirational Wardrobe ("Get the Look")** — zero spoken mentions; styling and mood drive imitation desire.
     - **T3 Everyday Micro-Crisis Prop Savior** — visible physical utility resolves a realistic local snag without reciting specs.
     - **T4 Serialized Chekhov's Gun** — `plant` early (optional unlinked cameo), `echo` naturally, `payoff` emotionally in a later episode where the link sits.
     - **T5 Intimate Ritual & Sensory Mood** — preparation ceremony, packaging tactility or scent memory without clinical efficacy claims.
     - **T6 Glow-Up / Counterattack** — empowerment or reversal styling on revenge, workplace or transformation arcs (avoid on gentle slice-of-life romance where tonal clash breaks immersion).
     - **T7 Playful Misunderstanding & Couple Twist** — item resolves a misunderstanding as the affectionate or comic punchline.
     - **Reject T8 (Direct Pain-Solution / Hard-Sell / AI Skin Demo)** on narrative entertainment episodes.
   - For **factual reviews, tutorials or explainers**, keep the existing promise-and-proof contract (`evidence_led`): show concrete tests, real limitations and honest pricing with required commercial disclosures rather than forcing a fictional T1–T7 plot.
3. **Scope AI-character and category guardrails.**
   - On **AI-rendered or virtual-character** channels, separate roles: characters ignite narrative context and desire, while the real listing carries physical proof and buyer reviews. Never write first-person AI usage testimonials, synthetic before/after skin effects, unverified AI swatches, AI medical/authority figures or crisis-pity urgency.
   - On **human-presented** channels, firsthand experience is valid only when actually tested and compliant with local advertising law.
   - For regulated categories (e.g. cosmetics, health, finance), check current local law and channel profile requirements (statutory disclosures, sample trial rules) before planning links.

## Stage 2 — Prose pass & handoff (after detailed story, before blind read)

Run once after expanding the detailed story and before the independent blind read:

1. **Type-specific story test:**
   - **T1, T3, T6, T7:** Removing the product must weaken or break the choice, reversal or payoff.
   - **T2:** Zero spoken product mentions; styling fits character means, weather and occasion.
   - **T4:** Match `serial.phase` — both `plant` and `echo` episodes may carry only an organic visual or recurring-choice presence (`plant-only` / `echo-only`) with no forced local payoff or premature reveal; reserve the primary commerce payoff for `payoff`, and use `promises` `outgoing`/`incoming` arc semantics only when the product carries an actual story question.
   - **T5:** Verify the sensory ritual measurably shifts anticipation, recognition or intimacy rather than sitting as decorative B-roll, with zero unsupported efficacy claims.
2. **Natural dialogue audit.** On narrative entertainment, cut commercial spec lists, slogan drops and unearned sales talk. Keep concrete details such as price or effort **only** when they establish a character's real cost or choice (for example, a T1 sacrifice).
3. **Update `storyboard/commerce.json` and return concise Stage 2 notes outside the blind-read packet:** confirm `integrationType`, `serial.phase` (if any), entry/payoff event keys (or `wardrobe-only`, `plant-only`, `echo-only`), and compliance status (`verified` vs `unverified`). Never disclose these notes to the blind reader before its initial account is frozen.

## Stage 3 — Storyboard direction & advisory conversion handoff

Apply during shot planning without adding burned-in subtitles, arrows, price tags or on-screen CTA graphics over moving video:

1. **Protect the opening.** On narrative entertainment, keep the opening beat on emotional tension, curiosity or relational friction rather than a product pitch.
2. **Stage legible product evidence only where the story calls for it.**
   - When the viewer must visually recognize the product (typically the climax turn on T1/T3/T4-payoff/T5/T6/T7, or a natural detail beat on T2), mark that beat in `storyboard_shot.moments[]` with `requiresRead: true` and `readWindow: {start, end}` in **untrimmed shot seconds** (never an array, never episode-relative timestamps, and never inside `shot_icons`). Keep camera attributes in `shot_icons`, verify the window survives any trim, and split a dedicated insert cut only when the shared view hides or upstages essential product identity (`boundaryBefore.keepCutReason`).
   - On a subtle T4 `plant` or `echo` episode (`serial.linkThisEpisode: false`), preserve exact prop continuity without forcing an unnatural hero spotlight that spoils a later reveal.
   - For each confirmed product, list its decisive views in `products[].reads` as `{shotId, momentId}`. Each named moment needs `requiresRead: true`, and its shot needs the product in `visual.props`. List that product first in `visual.props` so it stays near the front of the attached pictures. A confirmed, linked product without a valid read stops new video requests for its shots.
   - Write the product's visual contract once in `assets/props/<propId>/product.json` under `parity`: the exact variant, original listing photos with their SHA-256, and short checkable invariants. Mark the features that identify the listing `required`. Include the item count, closures and trim. Add `exactText` for a printed name. List sides the listing never shows in `unverifiedViews` and keep the camera off them. Use another `propId` for another variant.
3. **Assign fidelity verification to the stage with evidence (never certify unseen media):**
   - **Story:** confirm product identity, variant, supported claims and serial phase.
   - **Direction:** bind stable prop/costume IDs (`visual.props`, `visual.worn`, `wearerId`) and intended visible evidence; leave visual parity pending until assets exist.
   - **Image production:** compare generated prop/wardrobe assets against permitted real references.
   - **Video & assembly (`produce`):** inspect selected takes and final retained frames for visual drift (hardware, fabric, packaging), binding the check to the assembled master's `verifiedMasterSha256`; record a `holds` entry if parity fails. For listing-free brand placements (`listingUrl: null`), verify against the real brand asset rather than a marketplace URL.
   - **Publishing (`publish`):** recheck live listing URL/stock only when `listingUrl` is set and `serial.linkThisEpisode !== false`; always recheck visual parity if the master was rebuilt after assembly, plus platform disclosures, eligibility and active `holds`.
4. **Advisory off-video conversion handoff (executed by `produce` and `publish`, never by storyboard):** Record proposed caption alignment, disclosure requirements and first-comment product note ideas in `storyboard/commerce.json` (`pendingChecks`) so `generate-cover`, `produce` and `publish` reconcile them under existing authorization, single first-comment rules and private-first platform rules.

## Explicit requests

- **Audit an existing draft for forced PPL (read-only):** Run Stage 2 checks without editing files; cite exact events/shots where prominence breaks immersion, violates AI/category guardrails or loses plot connection, and suggest concrete T1–T7 rewrites only as advice.
- **Diagnose post-publish funnel drops:** Check sample size and comparable cohorts before changing story direction using [product integration](references/product-integration.md#post-publish-funnel-diagnostics).
