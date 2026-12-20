# Research props, wardrobe and backgrounds

## Contents

- [Inventory before registration](#1-inventory-before-registration)
- [When no search tool is available](#when-no-search-tool-is-available)
- [What to find](#2-what-to-find)
- [Record it on the sheet](#3-record-it-on-the-sheet)
- [Draw the prop from the real picture](#4-draw-the-prop-from-the-real-picture)
- [In the shots](#5-in-the-shots)

## 1. Inventory before registration

Read `storyboard_read {path, level:"assets"}`. Review the script, action, moments, each guide
and earlier shots of the same people and places. The automatic cues only flag likely omissions.
List every handled or story-specific object, change of clothes and set, even for a single shot.
Track money that moves between people, garments carried into a fitting and the outfit worn on
exit separately. A price spoken off camera or a routine adjustment to an existing collar may
need no new sheet. Preserve the original outfit until the change actually happens.

Before adding or changing a sheet, search for **at least three different useful real images
per asset**, download and inspect them. Include ordinary props, imaginary objects, one-off
backgrounds and abstract sets. Choose physical equivalents from the relevant period, region
and social setting. Study signs, notices and distinctive fixtures as part of the location.
Reuse a researched sheet across shots and camera views. Keep draft candidates in the story
until their evidence is ready. A previous generated frame cannot establish the real appearance.

### When no search tool is available

Read `assetSearch.next` before asking. If it is `continue_without_search`, continue for
all remaining props, outfits and backgrounds in this episode without asking again. Keep
existing research. Omit `research` for a new unsearched sheet. State the assumptions used
and compare against provided materials. Never invent sources or claim a search ran.

Use available plugin search first, then host web or image search when plugin search is
unavailable. If both are unavailable and there is no saved choice, **ask the user once**
with the host's question tool, in their language, including in unattended production.

- “Continue without search for this episode?” skips image research for this and later
  props, outfits and backgrounds, including after a restart.
- “Wait for search” leaves registration pending. Continue unrelated work.

Wait for an explicit answer. Silence, too few useful results, a broken URL or one failed
query cannot authorize skipping. Only after the user chooses to continue, submit a separate
`storyboard_apply` with `path`, the read's `expectedSha256` and
`assetSearch: {action:"skip", hostSearchUnavailable:true, confirmWithoutSearch:true, reason, userReply}`.
Give the actual reason and the user's answer. Reread the status. The choice belongs only
to that episode. On a request to resume, send `assetSearch:{action:"restore"}` the same way.
Keep registration, sheet images, guide placement and custody checks in either case.
For a shared location under this choice, call `image_plan` with the episode directory and
the shared location ID (or its front or back view). Save the output inside the episode.
A plan rooted at the channel sheet has no episode consent.

## 2. What to find

Search with the plugin's research tools and open what they return
([search connection and reading sources](story-material-research.md#2-verify-the-search-connection)):
a snippet or a thumbnail is a lead, not a look.

1. **What makes it the real thing.** The rule or the issuer's own form: a statute, the
   agency's template, the bank's or school's specimen. It says which parts must be there
   (who signs, what is dated, what is sealed) and which cannot be (a printed form where the
   law wants handwriting). `serp_web_search`, or `naver_search` for Korean material.
2. **What it looks like.** Pictures of actual examples: `serp_image_search`
   (`gl`/`hl` for the story's country) or `naver_search type:"image"`. The search returns
   addresses, not files: download the useful ones (the host's fetch, or `curl -L -o`) into
   `storyboard/images/research/<prop id>/` and open each saved file to view it. Read
   off the paper size, colour and orientation; where the title, body, date, signature and
   seal sit; handwriting or print; letterhead, numbering, stamps and their colour; how the
   thing is folded, bound, enveloped or worn with use. An official PDF form is a picture
   too: render its page to a PNG (`pdftoppm -png`, or a browser screenshot) and save that.
3. **Whether the story's version exists.** Research can show the assumed prop is not what
   people receive: the result is announced on a list, the will is a notarised deed, the
   notice comes by registered post. Change the prop, revise the shot stories and lines that
   named the old one with the story tools, and tell the user what changed; do not keep the
   imagined one.

If a page is inaccessible, find another. Hold the affected asset if fewer than three
usable images remain. A generated mock-up, search thumbnail or resized copy adds no evidence.

## 3. Record it on the sheet

Use `SB_DOC.props` or `SB_DOC.locations`. Keep images relative to the storyboard, or to
the shared location's `background.json` for a shared sheet. For each source, save the
public page URL, original image file and a concrete observation. Cite several views from
one page only if they show genuinely different pictures. Use this shape with real values.

```json
{
  "research": {
    "query": "museum late medieval silver pennies hammered edge obverse reverse",
    "sources": [
      {"url":"https://example.org/obverse","image":"images/research/penny/face.jpg","observed":"The rim is uneven."},
      {"url":"https://example.org/reverse","image":"images/research/penny/back.jpg","observed":"The stamp falls off centre."},
      {"url":"https://example.org/edge","image":"images/research/penny/side.jpg","observed":"The edge is thin and unreeded."}
    ],
    "observed": "Show a thin hammered silver disc with an irregular smooth rim and a faint off-centre stamp."
  }
}
```

Compare scale, construction, material, wear and markings. For clothes include seams, fasteners,
layering and fit on the registered body. For a location compare plan, circulation, building
materials, entrances, sightlines, lighting and period details. Reconcile disagreements against
a reliable period source. Write the supported visible details in English in `observed`.

Then write `description` from `observed`, in English, with the story's own names, amounts
and dates. Words the prop displays go inside quotation marks in the story's language:
`shot_image` leaves a description with another script outside quotes out of the prompt.
The words on a document agree with the lines spoken about it.

## 4. Draw the prop from the real picture

Make the prop's own picture before any shot shows it, plus one per condition the story
reaches (intact, torn, folded) as `references`. Draw a flat thing (a page, a card, a
screen) square-on. Draw a solid object (a bag, a box, a bottle) at a three-quarter angle,
so its front and one side show in the same picture: `shot_image` sends one picture per
prop, and a square-on view of a solid object shows no side.

- Use the sheet ID as `assetId` for `image_plan`. Use `<id>-front` and `<id>-back` for
  opposing camera views of one location. Supply the set guide or opposite panel first for
  composition. Apply the observed details to every relevant view. For a Google Flow handoff,
  use Ego Lite with the returned `prompt` and ordered `referenceImages`. Check the three
  studies are attached once each and verify the selected model and resolution before generation.
  For host handoffs include the returned `researchImages`. Follow
  [image routing](../../_shared/image-routing.md) and the current host rules.
- The real structure stays; the particulars are the story's. A real institution's logo and
  official seal, a real person's name, signature, face or numbers, and working account,
  serial or registration numbers give way to invented ones of the same kind, in the same
  place, size and colour, unless the user asks for that real one. A certificate without
  any crest or seal is as wrong as one with the real crest. For banknotes and IDs read the
  issuer's reproduction rules before a flat full view.
- A found picture is for looking and for conditioning the prop's own picture. It becomes
  `imageUrl` or a `references` entry, which ride into every shot, only when its terms allow
  reuse; record them in the source's `license`.
- A photo the user supplies of their own product is the prop's picture as it is. Save it
  under `storyboard/images/research/<prop id>/`, record it as the source (§3) with a
  `license` that says the user supplied it, and set that file as `imageUrl` without
  redrawing it. Its logo and labels stay as they are: the user asked for that real one.
  Keep the original and record the three studies separately.

View the result beside the saved real picture and `observed`: every required part
present and in place, words spelled as written, nothing a real one never carries. Fix the
prop picture before the shots; a wrong sheet repeats in every frame.

## 5. In the shots

- Use `storyboard_apply` with the current `expectedSha256`, complete `propSheet` or
  `globals.SB_DOC` and stable IDs. Keep the existing [continuity ledger](prop-continuity.md).
  For money set `kind:"money"`, positive integer `quantity` and `tracking:"continuity"`.
  Give each identifiable lot an initial holder, location and condition. Record transfers and
  `visual.propUsage` start and end points. Use `kind:"document"` for documents.
- For a distinct garment set `kind:"costume"` and `wearerId`. At a change record
  `visual.worn:{mina:"navy-coat"}`. The outfit stays with Mina even after a cutaway.
  Use `{mina:"default"}` when she returns to her original clothing. For a garment still
  on a hanger record her actual worn outfit and link the held garment separately.
- Include the relevant IDs in `visual.props` and in `visibleSubjects` on the guides
  where they appear. Keep the current camera, character panels and staging. Supply the
  approved prop image via `imageUrl` or versioned `references` before making the shot.
- Reread `level:"assets"` after editing. Check each listed shot against the story, including
  objects the automatic detector missed. On new v2 boards record `visual.assetReview.basis`
  from that shot's report via `shotsById` with the complete shot. Explain a false cue in
  `assetReview.excluded` by category, for example `{"money":"The price is spoken off screen."}`.
  Review again when the basis changes. Resolve issues before any shot, video or direct
  editor work. Use `shot_image`, `video_plan` and `flow_session` for the selected route.
  Never bypass review by calling a provider directly or copying an unverified frame.
