---
name: glossary
description: >
  Looks up screenwriting terms, production techniques and visual styles in the read-only glossary. Use for 용어사전, a glossary entry or a definition of a directing term.
argument-hint: "[term or category]"
allowed-tools: ["mcp__social-flow__glossary_read", "mcp__plugin_social-flow_social-flow__glossary_read"]
---

# Glossary

Call `glossary_read({})` and use the returned story terms, styles, techniques and guides to answer the requested lookup or list. For situational cinematography framing comparisons, call `glossary_read({ section: "patterns" })` for the compact topic index, or pass `topic` and optional `format` (`"16:9"` or `"9:16"`) for bounded conditional comparisons. If the term is absent, say so. This skill is always read-only, including when a request asks to add or revise a definition. It needs no author assignment, project setup or episode write.
