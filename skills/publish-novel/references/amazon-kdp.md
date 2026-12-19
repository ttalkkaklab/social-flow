# Amazon KDP (Kindle eBook) Playbook

> **Freshness** — verified 2026-12-19 · recheck every 90 days · source: KDP Supported Languages (`https://kdp.amazon.com/en_US/help/topic/G200673300`), KDP AI Content Guidelines (`https://kdp.amazon.com/en_US/help/topic/G200672390`), KDP Royalty & Pricing (`https://kdp.amazon.com/en_US/help/topic/G200634560`), KDP Cover Guidelines (`https://kdp.amazon.com/en_US/help/topic/G6GTK3T3NUHKLEFX`), KDP Select Requirements (`https://kdp.amazon.com/en_US/help/topic/GD9PMU58BV24QFZ7`), KDP Book Status (`https://kdp.amazon.com/en_US/help/topic/G200627450`).

## Contents

- [Eligibility & Language Check](#eligibility-language-check)
- [EPUB & Cover Verification](#epub-cover-verification)
- [AI Disclosure & Rights](#ai-disclosure-rights)
- [Manual Bookshelf Submission Checklist](#manual-bookshelf-submission-checklist)

## Eligibility & Language Check

- **Korean is unsupported on Amazon KDP eBooks.** `novel_check` automatically sets `kdp: "blocked"` (`unsupported_publication_language`) for Korean manuscripts while keeping generic EPUB builds available locally.
- Never mismatch the Bookshelf language setting, OPF `<dc:language>`, and actual manuscript prose; unsupported-language books risk removal from sale.
- Prepare an English (or other KDP-supported language) edition with accurate `provenance.translation` before targeting KDP.

## EPUB & Cover Verification

- Use the dedicated `dist/[release-id]/kdp/[book].epub` artifact (`omitHtmlCoverPage: true`) so an interior HTML cover page does not duplicate the separate marketing cover uploaded in Bookshelf.
- Validate the EPUB with **EPUBCheck** and inspect layout, TOC navigation, scene breaks, and glyphs in **Kindle Previewer** before uploading.
- Marketing cover: upload JPEG or TIFF separately in Bookshelf (ideal **1600×2560**, 1:1.6 aspect ratio), matching title and author metadata exactly.

## AI Disclosure & Rights

- **Mandatory AI disclosure:** KDP requires disclosing AI-generated text, images, or translations even after substantial human editing. Review `dist/[release-id]/kdp/metadata.json` (`aiDisclosure`) and complete Amazon's Bookshelf declaration accurately.
- **Pricing (US 70% royalty option):** Effective July 7, 2026, the US 70% list-price range is **$2.99–$12.99** (subject to Amazon's eligibility and territory rules).
- **KDP Select / Kindle Unlimited exclusivity:** Enrollment generally commits the digital edition to Amazon exclusivity for 90 days with auto-renewal unless disabled. Resolve all active external digital distributions (Royal Road, Patreon, Substack, Postype, Korean serializations, personal sites) recorded in `distributionInventory[]` before enrolling.

## Manual Bookshelf Submission Checklist

1. Confirm `novel_check` shows `kdp` unblocked (no language, cover, provenance, or exclusivity errors).
2. Confirm external EPUBCheck + Kindle Previewer review passed.
3. Open KDP Bookshelf manually (never automate final KDP submission clicks; keep legal, tax, payout, and `Publish Your Kindle eBook` strictly human-operated).
4. Record the submitted/live ASIN, status (`review_pending` / `live_verified`), and observed remote state via `novel_release` (`action: "record_manual_outcome"`). Note that a book can return to Draft after KDP review.
