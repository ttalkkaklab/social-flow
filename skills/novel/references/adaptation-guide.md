# Novel Adaptation Guide

Shared contract used by `agents/novel-author.md` and direct runs of the `novel` skill.

## Converting Episode Scripts into Novel Prose

1. **Preserve narrative spine, drop video framing.**
   - Use each episode's `storyStages` (`lack`, `goal`, `obstacle`, `choice`, `change`) and ordered `events` as the causal backbone.
   - Strip video-only scaffolding: shot labels (`SHOT 1`, `[CU]`), camera moves (`CAMERA:`, `PAN`), CTA reminders, and raw `{{dialogue:...}}` markers.
2. **Add interiority and transitions.**
   - Video scripts record observable actions only. Novel prose adds the POV character's internal thought, sensory grounding, and pacing pauses between cuts.
   - Bridge consecutive episodes smoothly (time transitions, emotional carryover, scene resets) so chapters read as one continuous book rather than disconnected short scripts.
3. **Protect POV knowledge boundaries.**
   - When `character_memory` is present, request a slice filtered with `povHolder` and exclusive `knowledgeBefore` tick.
   - A POV character must not act on or narrate secrets revealed in later episodes or witnessed only by another character.
   - Keep novel-only additions in the novel's `bible.md`; never mutate episode `character_memory`.
4. **Chapter sizing targets (guidance, not hard creative gates).**
   - Korean web-novel serialization (Munpia / Novelpia / Naver Challenge): aim for 3,000–5,500 non-space characters per chapter (Novelpia PLUS requires ≥3,000 non-space characters per serialized episode excluding prologue, and ≥15 episodes).
   - English web-serial (Royal Road / Patreon / Substack): aim for 1,500–3,500 words per chapter with a clear chapter-end hook.
   - Combined `serial_and_book` mode: write chapters at serial length and assign `part` labels (e.g., `Part I`) so the compiled EPUB groups naturally into acts.
5. **Translation and bilingual provenance.**
   - When adapting Korean episodes into an English novel (or vice versa), set `editorial.dialoguePolicy: "translated_with_source_links"`, record `metadata.sourceLanguages`, and update `provenance.translation` accurately.
   - Never claim a translated quotation preserves exact source wording.
6. **Clean public identifiers.**
   - Keep internal episode slugs (e.g., `ep01-opening`) strictly in `sourceSpans[]` inside `book.json`, never in chapter titles, prose, or blurbs.
