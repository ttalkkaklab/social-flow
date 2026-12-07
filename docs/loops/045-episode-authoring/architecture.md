# Tab naming and architecture acceptance

The follow-up adds four release checks to the original score. Each must pass before merging to dev.

1. The review UI, skills and MCP discovery use the canonical tab identifiers `story`, `storyboard`, `prompt` and `glossary`. The glossary remains available throughout.
2. Each tab has a discoverable primary entry point, the requested Korean label and a defined scope. Story writes the synopsis and detail, Storyboard directs scenes and shots, Prompt saves planned text, and Glossary reads the supported vocabulary.
3. The tab APIs reuse the document revision guard, directed board revision and supported catalogues. Old tool names, stage records and review links continue to resolve.
4. Installed-tool calls, the offline EP02 export and the full repository checks pass on the final source.
