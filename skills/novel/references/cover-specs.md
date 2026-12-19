# Novel Cover Specifications & Routing

## Platform Cover Requirements

| Target | Custom Cover | Recommended Size | Allowed Formats | Notes |
| --- | --- | --- | --- | --- |
| Generic EPUB 3.3 / Apple Books | Yes | 1600×2560 (or ≤4M px interior) | JPEG, PNG | Validate embedded image bytes and keep embedded images under 4M pixels for Apple Books compatibility. |
| Amazon KDP | Yes (required) | 1600×2560 (1:1.6) | JPEG, TIFF | Upload marketing cover separately in Bookshelf; `novel_package` omits the extra HTML cover page in `kdp/[book].epub` to avoid duplicate covers. |
| Munpia / Novelpia | Yes | 1200×1800 (2:3) | JPEG, PNG | Verify commercial rights and AI-artwork eligibility for specific programs (Munpia casting and Novelpia contests prohibit AI covers). |
| Naver Challenge League | **No** | Genre default | Platform-provided | Custom cover uploads are not available in Challenge League; select a genre default cover on the platform. |
| Royal Road | Yes | 400×600 (2:3) | JPEG, PNG | Verify legibility at small card size and Royal Road's crop tool. |
| Postype / Patreon / Substack | Yes | 1200×1200 (Postype), 1200×675 (Patreon), 1456×1048 (Substack) | JPEG, PNG | Do not assume one square cover fits every header surface without checking crop. |

## Image Generation & Typography Routing

- Follow `AGENTS.md`:
  - **In Codex:** generate and edit cover artwork in Google Flow through Ego Lite (default Nano Banana at 2K; verify selected model and output resolution; ask before switching tools or resolution). Never pass a `novels/` directory to episode-scoped `flow_session` tools.
  - **Outside Codex:** use GPT Image 2 (`gpt-image-2`) when the image model renders readable title/author text, or generate clean text-free artwork and render typography deterministically via local HTML + headless Chrome capture.
- Never silently upscale a smaller image to satisfy a target cover dimension.
- Always record actual `provenance.coverArtwork` and `provenance.coverTypography` in `book.json` via `novel_manage`.
- `novel_check` validates real image headers (`image-media.ts`) and rejects extension/MIME mismatches (such as a PNG renamed to `.jpg`).
