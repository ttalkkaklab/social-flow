---
name: novel
description: >
  Adapts episodes into novel chapters and EPUB. Stops before distribution. Use when the
  user asks to "소설 만들어", "에피소드 소설로 묶어", "웹소설로 변환", "EPUB 만들어",
  "compile episodes into a novel", "build ebook", or update a channel book under
  data/[channel]/novels/[book]/. Collects ordered episode scripts and POV-safe canon,
  drafts cohesive chapters for serialization and books, validates covers, AI provenance,
  rights and platform policies, packages immutable EPUB 3.3 and serial handoff bundles,
  and refreshes the Storyboard -> Novels offline library view.
argument-hint: "[channel] [book-slug] [episodes...]"
allowed-tools: ["Read", "Write", "Edit", "Glob", "Bash", "Agent", "AskUserQuestion", "mcp__social-flow__project_manage", "mcp__plugin_social-flow_social-flow__project_manage", "mcp__social-flow__novel_source_collect", "mcp__plugin_social-flow_social-flow__novel_source_collect", "mcp__social-flow__novel_manage", "mcp__plugin_social-flow_social-flow__novel_manage", "mcp__social-flow__novel_chapter_write", "mcp__plugin_social-flow_social-flow__novel_chapter_write", "mcp__social-flow__novel_check", "mcp__plugin_social-flow_social-flow__novel_check", "mcp__social-flow__novel_package", "mcp__plugin_social-flow_social-flow__novel_package"]
---

# Novel compilation and packaging

This skill turns ordered channel episodes under `data/[channel]/episodes/` into a
novel under `data/[channel]/novels/[book]/`, builds immutable EPUB 3.3 and
platform-formatted handoff bundles, and refreshes the **Storyboards -> Novels**
submenu in the offline review library. It stops before any external platform upload
(use `publish-novel` for release tracking and manual/authorized handoff).

Read [adaptation guide](references/adaptation-guide.md) and
[cover specs](references/cover-specs.md) before drafting chapters or preparing covers.

## Procedure

1. **Resolve workspace and collect episode canon.**
   - Call `project_manage` (`action: "status"`) to confirm the absolute `workspace` and configured `channel`.
   - Call `novel_source_collect` with an **explicit ordered `episodes[]` list** or an approved `series` (never guess order from lexicographic directory names).
   - Inspect every episode's `classification` (`reviewed_story`, `legacy_prose`, `legacy_board_only`, `partial`, `missing`, `invalid`) and `anomalies`. If any episode is `missing`, `invalid`, or `partial`, confirm with the user before reconstructing or excluding it.

2. **Confirm editorial plan, provenance, and targets before writing.**
   - Confirm with the user:
     - Book title, slug, author name, target language (`ko`, `en`, etc.), POV, tense, and chaptering mode (`serial_and_book`, `serial_only`, `book_only`).
     - Target platforms (`epub-generic`, `munpia`, `novelpia`, `naver-challenge`, `postype`, `royalroad`, `patreon`, `substack`, `kdp`).
     - Accurate `provenance` (`sourceScript`, `chapterText`, `translation`, `coverArtwork`, `coverTypography`) and any active `agreements` or `distributionInventory`.
   - Warn upfront if a target conflicts with language or AI policy (for example, Korean manuscripts cannot be published on Amazon KDP, and Munpia casting / Novelpia contests reject AI-generated text or covers).

3. **Initialize the novel and continuity bible.**
   - Call `novel_manage` (`action: "init"`) to create `data/[channel]/novels/[book]/book.json`.
   - Compile `bible.md` from `profile.md`, cast `identity.md` files, and the collected episode summary using `novel_manage` (`action: "write_bible"`). Include each cast member's confirmed speech notes, and only the relationships established by that point in the story. Keep future-revelation notes separated from POV-safe chapter packets.

4. **Draft and revise chapters.**
   - Delegate each chapter (or scoped arc) to the `novel-author` agent when the host supports subagents, or follow [adaptation guide](references/adaptation-guide.md) directly on tools-only hosts.
   - Pass only POV-safe memory slices (`knowledgeBefore`) and the previous chapter's closing so future canon never leaks backward.
   - Save every chapter with `novel_chapter_write` (`expectedBookRevision` + `expectedSha256: null` on create, current `bodySha256` on update). Never overwrite a manual user edit without resolving the SHA conflict first.

5. **Prepare and validate covers (optional for local EPUB; required for KDP).**
   - Follow [cover specs](references/cover-specs.md) and workspace image routing (`AGENTS.md`): in Codex use Google Flow via Ego Lite (Nano Banana at 2K, verified); outside Codex use GPT Image 2 for text-bearing covers or generate clean artwork plus deterministic HTML/Chrome typography.
   - Never silently upscale an image to meet a store spec, and never pass a novel directory to episode-only `flow_session` tools.
   - Save verified cover files under `data/[channel]/novels/[book]/cover/` and register their relative paths via `novel_manage` (`action: "update_meta"`).

6. **Validate readiness and build immutable release package.**
   - Call `novel_check`. Review independent statuses (`editorial`, `localPackage`, `epubConformance`, and each platform target). Fix all `localPackage` errors (unresolved `{{dialogue:...}}`, leaked internal episode slugs, invalid XML chars, cover MIME mismatches).
   - Call `novel_package` to atomically emit `dist/[release-id]/manifest.json`, `[book].epub`, `reader.html`, and all non-blocked `serial/[platform]/` and `kdp/` bundles.
   - Refresh the offline review library so the new novel appears under **Storyboards -> Novels**:
     ```bash
     node skills/channel/references/review-library.js data/[channel]
     ```
   - Report the local reader path, EPUB path, release ID/digest, and any blocked platforms. Stop here.
